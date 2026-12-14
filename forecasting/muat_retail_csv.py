r"""Membersihkan & memuat dataset retail_store_inventory.csv (Kaggle) ke perusahaan B Vent.

Contoh pemakaian (di folder stock-opname-backend):
  1. Ekspor paket CSV bersih saja (tanpa koneksi database):
       .\.venv\Scripts\python.exe muat_retail_csv.py --ekspor-saja --sampai 2026-12-14
       .\.venv\Scripts\python.exe muat_retail_csv.py --ekspor-saja --sampai 2026-12-17

  2. Muat ke PT Jaya Abadi (JYA112) untuk latihan hari ini + latih AutoGluon:
       .\.venv\Scripts\python.exe muat_retail_csv.py --sampai 2026-12-14 --latih

  3. Persiapan Kamis malam untuk presentasi Jumat (18 Des 2026):
       .\.venv\Scripts\python.exe muat_retail_csv.py --sampai 2026-12-17 --jadwal-tutup 2026-12-18 --latih

Hanya perusahaan dengan kode --kode (bawaan: JYA112 / PT Jaya Abadi) yang diperbarui.
Perusahaan kedua (TKM001 / Toko Maju Jaya) tetap dibiarkan kosong untuk pembanding demo.
"""
from __future__ import annotations

import argparse
import csv
import shutil
import socket
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import pandas as pd
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app import operasional, prediksi_ag
from app.analisis import analisis as hitung_analisis
from app.analisis import hari_ini
from app.config import settings
from app.database import SessionLocal
from app.ramalan import ramal
from app.schemas import BarangOut
from katalog_retail import KOLOM_DIBUANG, info_produk

ZONA = ZoneInfo("Asia/Jakarta")
CSV_BAWAAN = Path(r"c:\Users\USER\Downloads\retail_store_inventory.csv")
FOLDER_DEMO = Path("data_demo")


def _baca_dan_bersihkan(jalur_csv: Path, toko: str, n_hari: int, tgl_sampai: date) -> tuple[list[date], list[dict], list[dict]]:
    if not jalur_csv.exists():
        raise FileNotFoundError(f"Berkas CSV tidak ditemukan: {jalur_csv}")

    df_mentah = pd.read_csv(jalur_csv)
    total_awal = len(df_mentah)

    kolom_ada = [c for c in KOLOM_DIBUANG if c in df_mentah.columns]
    df = df_mentah.drop(columns=kolom_ada).copy()
    df = df[df["Store ID"] == toko].copy()
    if df.empty:
        raise ValueError(f"Store ID '{toko}' tidak ditemukan di {jalur_csv}")

    df["Date"] = pd.to_datetime(df["Date"]).dt.date
    semua_tgl = sorted(df["Date"].unique())
    if len(semua_tgl) < n_hari:
        raise ValueError(f"Jumlah hari di CSV ({len(semua_tgl)}) kurang dari --hari {n_hari}")

    tgl_asli = semua_tgl[-n_hari:]
    df = df[df["Date"].isin(tgl_asli)].sort_values(["Product ID", "Date"]).copy()

    # Geser tanggal agar hari terakhir tepat jatuh pada tgl_sampai
    peta_tgl = {
        lama: (tgl_sampai - timedelta(days=n_hari - 1 - idx))
        for idx, lama in enumerate(tgl_asli)
    }
    daftar_tgl = [peta_tgl[t] for t in tgl_asli]

    produk_ids = sorted(df["Product ID"].unique())
    katalog: list[dict] = []
    semua_trx: list[dict] = []

    for idx_p, pid_str in enumerate(produk_ids):
        sub = df[df["Product ID"] == pid_str].sort_values("Date")
        baris_akhir = sub.iloc[-1]
        meta = info_produk(
            pid_str,
            kategori_csv=str(baris_akhir.get("Category", "Lainnya")),
            harga_usd=float(baris_akhir.get("Price", 10.0)),
        )

        # Deret Units Sold 100% asli dari CSV
        peta_jual = {peta_tgl[r["Date"]]: int(round(float(r["Units Sold"]))) for _, r in sub.iterrows()}
        seri_jual = [max(0, peta_jual.get(t, 0)) for t in daftar_tgl]

        # Kalibrasi stok_minimum & stok_akhir menggunakan kecepatan permintaan model statistik
        ram = ramal([float(v) for v in seri_jual[-30:]], tgl_sampai, horizon=14)
        laju_harian = max(1.0, sum(ram.fc[:10]) / 10.0)
        rata_90 = max(1.0, sum(seri_jual) / len(seri_jual))

        stok_min = max(50, int(round((laju_harian * 3.0) / 5.0) * 5))
        jml_pesan = max(100, int(round((laju_harian * 10.0) / 10.0) * 10))

        tier = meta["tier"]
        if tier == "restock":
            stok_akhir = max(10, int(round(stok_min * 0.55)))
        elif tier == "segera":
            stok_akhir = int(round(stok_min + laju_harian * 4.5))
        elif tier == "pantau":
            stok_akhir = int(round(stok_min + laju_harian * 8.5))
        else:
            stok_akhir = int(round(stok_min + laju_harian * 18.0))

        kedaluwarsa = (
            (tgl_sampai + timedelta(days=int(meta["hari_kedaluwarsa"]))).isoformat()
            if meta["hari_kedaluwarsa"] is not None
            else None
        )

        # Susun rantai transaksi mundur dari stok_akhir agar 100% konsisten & bebas stok negatif
        running = stok_akhir
        lot_masuk = max(100, int(round((rata_90 * 8.5) / 10.0) * 10))
        trx_mundur: list[dict] = []

        for d in range(n_hari - 1, -1, -1):
            tgl_d = daftar_tgl[d]
            jual = seri_jual[d]

            if jual > 0:
                if d == n_hari - 1:
                    jam_keluar = time(7, 30 + (idx_p % 25))
                else:
                    menit_acak = (idx_p * 17 + d * 13) % 300
                    jam_keluar = time(14 + (menit_acak // 60), menit_acak % 60)
                waktu_keluar = datetime.combine(tgl_d, jam_keluar, tzinfo=ZONA)
                sebelum = running + jual
                sesudah = running
                trx_mundur.append({
                    "product_id": pid_str,
                    "kode": meta["kode"],
                    "nama": meta["nama"],
                    "tanggal": tgl_d,
                    "waktu": waktu_keluar,
                    "jenis": "keluar",
                    "jumlah": jual,
                    "perubahan": -jual,
                    "stok_sebelum": sebelum,
                    "stok_sesudah": sesudah,
                    "catatan": "Penjualan ritel harian",
                })
                running = sebelum

            # Kiriman pemasok berkala sebelum 7 hari terakhir (supaya kurva 7 hari terakhir turun alami)
            if d < n_hari - 7 and (d + idx_p) % 8 == 2 and running > (stok_min + lot_masuk):
                menit_pagi = (idx_p * 11 + d * 7) % 120
                jam_masuk = time(8 + (menit_pagi // 60), menit_pagi % 60)
                waktu_masuk = datetime.combine(tgl_d, jam_masuk, tzinfo=ZONA)
                sebelum = running - lot_masuk
                sesudah = running
                trx_mundur.append({
                    "product_id": pid_str,
                    "kode": meta["kode"],
                    "nama": meta["nama"],
                    "tanggal": tgl_d,
                    "waktu": waktu_masuk,
                    "jenis": "masuk",
                    "jumlah": lot_masuk,
                    "perubahan": lot_masuk,
                    "stok_sebelum": sebelum,
                    "stok_sesudah": sesudah,
                    "catatan": f"Restock pemasok ({meta['pemasok']})",
                })
                running = sebelum

        trx_urut = list(reversed(trx_mundur))
        _validasi_rantai(meta["nama"], trx_urut, stok_akhir)
        semua_trx.extend(trx_urut)

        katalog.append({
            "product_id": pid_str,
            "kode": meta["kode"],
            "nama": meta["nama"],
            "kategori": meta["kategori"],
            "satuan": meta["satuan"],
            "lokasi": meta["lokasi"],
            "stok": stok_akhir,
            "stok_minimum": stok_min,
            "harga": meta["harga"],
            "pemasok": meta["pemasok"],
            "kedaluwarsa": kedaluwarsa,
            "jumlah_pesan_ulang": jml_pesan,
            "tier": tier,
            "seri_jual": seri_jual,
        })

    semua_trx.sort(key=lambda r: (r["waktu"], r["kode"]))
    print(
        f"[bersih] CSV awal: {total_awal:,} baris -> disaring toko {toko} ({n_hari} hari: "
        f"{daftar_tgl[0]} s/d {daftar_tgl[-1]}): {len(katalog)} produk, {len(semua_trx):,} transaksi."
    )
    return daftar_tgl, katalog, semua_trx


def _validasi_rantai(nama: str, trx_urut: list[dict], stok_akhir: int) -> None:
    if not trx_urut:
        raise AssertionError(f"Transaksi kosong untuk {nama}")
    for idx, t in enumerate(trx_urut):
        if t["jumlah"] <= 0:
            raise AssertionError(f"Jumlah <= 0 pada {nama}: {t}")
        if t["stok_sebelum"] < 0 or t["stok_sesudah"] < 0:
            raise AssertionError(f"Stok negatif pada {nama}: {t}")
        if t["stok_sesudah"] != t["stok_sebelum"] + t["perubahan"]:
            raise AssertionError(f"Selisih saldo tidak konsisten pada {nama}: {t}")
        if idx > 0 and trx_urut[idx - 1]["stok_sesudah"] != t["stok_sebelum"]:
            raise AssertionError(f"Rantai saldo terputus pada {nama} indeks {idx}")
    if trx_urut[-1]["stok_sesudah"] != stok_akhir:
        raise AssertionError(f"Stok akhir transaksi ({trx_urut[-1]['stok_sesudah']}) != stok barang ({stok_akhir})")


def _ringkasan_status(katalog: list[dict]) -> dict[str, int]:
    hitung: dict[str, int] = {}
    for idx, b in enumerate(katalog, start=1):
        bo = BarangOut(
            id=str(idx),
            nama=b["nama"],
            kode=b["kode"],
            kategori=b["kategori"],
            lokasi=b["lokasi"],
            satuan=b["satuan"],
            stok=float(b["stok"]),
            stokMin=float(b["stok_minimum"]),
            harga=float(b["harga"]),
            emoji="",
            gambar=None,
            pemasok=b["pemasok"],
            kedaluwarsa=b["kedaluwarsa"],
            jumlahPesanUlang=float(b["jumlah_pesan_ulang"]),
        )
        seri30 = [float(v) for v in b["seri_jual"][-30:]]
        hasil = hitung_analisis(bo, seri30, [0.0] * 30, hari=7, detail=False)
        lbl = hasil.status.label
        hitung[lbl] = hitung.get(lbl, 0) + 1
    return hitung


def _ekspor_csv(tgl_sampai: date, katalog: list[dict], semua_trx: list[dict]) -> tuple[Path, Path]:
    FOLDER_DEMO.mkdir(parents=True, exist_ok=True)
    tag = tgl_sampai.isoformat()
    f_barang = FOLDER_DEMO / f"barang_retail_{tag}.csv"
    f_riwayat = FOLDER_DEMO / f"riwayat_retail_{tag}.csv"

    with f_barang.open("w", newline="", encoding="utf-8") as fb:
        w = csv.writer(fb)
        w.writerow([
            "Kode Barang", "Nama Barang", "Kategori", "Lokasi", "Satuan",
            "Stok", "Stok Minimum", "Harga", "Pemasok", "Tanggal Kedaluwarsa", "Jumlah Pesan Ulang",
        ])
        for b in katalog:
            w.writerow([
                b["kode"], b["nama"], b["kategori"], b["lokasi"], b["satuan"],
                b["stok"], b["stok_minimum"], b["harga"], b["pemasok"],
                b["kedaluwarsa"] or "", b["jumlah_pesan_ulang"],
            ])

    with f_riwayat.open("w", newline="", encoding="utf-8") as fr:
        w = csv.writer(fr)
        w.writerow(["Tanggal", "Kode Barang", "Nama Barang", "Jenis", "Jumlah", "Catatan"])
        for t in semua_trx:
            w.writerow([
                t["tanggal"].isoformat(), t["kode"], t["nama"],
                t["jenis"], t["jumlah"], t["catatan"],
            ])

    return f_barang, f_riwayat


def _cek_port_db() -> bool:
    parsed = urlparse(settings.database_url.replace("+psycopg", ""))
    host = parsed.hostname or "127.0.0.1"
    port = parsed.port or 5432
    target_host = "127.0.0.1" if host == "localhost" else host
    try:
        with socket.create_connection((target_host, port), timeout=2.0):
            return True
    except OSError:
        return False


def _muat_ke_db(
    kode_perusahaan: str,
    katalog: list[dict],
    semua_trx: list[dict],
    jadwal_tutup: date | None,
    latih_ag: bool,
) -> None:
    if not _cek_port_db():
        print(
            "\n[perhatian] Database PostgreSQL (localhost:5432) belum menyala.\n"
            "Nyalakan Docker Desktop terlebih dahulu, lalu jalankan:\n"
            "  docker compose up -d\n"
            "Setelah itu ulangi perintah muat_retail_csv.py ini."
        )
        sys.exit(2)

    try:
        operasional.pastikan_skema()
    except OperationalError:
        print(
            "\n[perhatian] Database PostgreSQL (localhost:5432) belum menyala.\n"
            "Nyalakan Docker Desktop terlebih dahulu, lalu jalankan:\n"
            "  docker compose up -d\n"
            "Setelah itu ulangi perintah muat_retail_csv.py ini."
        )
        sys.exit(2)

    with SessionLocal() as db:
        perusahaan = db.execute(
            text("SELECT id, kode, nama FROM perusahaan WHERE upper(kode) = :k"),
            {"k": kode_perusahaan.strip().upper()},
        ).mappings().first()
        if not perusahaan:
            sys.exit(f"Perusahaan dengan kode '{kode_perusahaan}' tidak ditemukan di database.")

        pid = int(perusahaan["id"])
        uid = db.execute(
            text(
                "SELECT id FROM pengguna WHERE perusahaan_id = :p "
                "ORDER BY CASE peran WHEN 'leader' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, id LIMIT 1"
            ),
            {"p": pid},
        ).scalar()

        # Hapus hanya data stok perusahaan target (akun pengguna & perusahaan lain tidak disentuh)
        db.execute(text("DELETE FROM transaksi_log WHERE perusahaan_id = :p"), {"p": pid})
        n_trx_lama = db.execute(text("DELETE FROM transaksi WHERE perusahaan_id = :p"), {"p": pid}).rowcount
        db.execute(
            text("DELETE FROM opname_item WHERE opname_sesi_id IN (SELECT id FROM opname_sesi WHERE perusahaan_id = :p)"),
            {"p": pid},
        )
        db.execute(text("DELETE FROM opname_sesi WHERE perusahaan_id = :p"), {"p": pid})
        db.execute(text("DELETE FROM impor_batch WHERE perusahaan_id = :p"), {"p": pid})
        n_brg_lama = db.execute(text("DELETE FROM barang WHERE perusahaan_id = :p"), {"p": pid}).rowcount
        db.execute(text("DELETE FROM kategori WHERE perusahaan_id = :p"), {"p": pid})

        peta_kat: dict[str, int] = {}
        for nama_kat in sorted({b["kategori"] for b in katalog}):
            kid = db.execute(
                text("INSERT INTO kategori (perusahaan_id, nama) VALUES (:p, :n) RETURNING id"),
                {"p": pid, "n": nama_kat},
            ).scalar()
            peta_kat[nama_kat] = int(kid)

        peta_brg: dict[str, int] = {}
        for b in katalog:
            bid = db.execute(
                text(
                    """
                    INSERT INTO barang (
                        perusahaan_id, kode, nama, kategori_id, lokasi, satuan,
                        stok, stok_minimum, harga, emoji, pemasok, kedaluwarsa, jumlah_pesan_ulang
                    )
                    VALUES (
                        :p, :kode, :nama, :kid, :lokasi, :satuan,
                        :stok, :smin, :harga, '', :pemasok, :exp, :pesan
                    )
                    RETURNING id
                    """
                ),
                {
                    "p": pid,
                    "kode": b["kode"],
                    "nama": b["nama"],
                    "kid": peta_kat[b["kategori"]],
                    "lokasi": b["lokasi"],
                    "satuan": b["satuan"],
                    "stok": b["stok"],
                    "smin": b["stok_minimum"],
                    "harga": b["harga"],
                    "pemasok": b["pemasok"],
                    "exp": b["kedaluwarsa"],
                    "pesan": b["jumlah_pesan_ulang"],
                },
            ).scalar()
            peta_brg[b["kode"]] = int(bid)

        baris_insert = [
            {
                "p": pid,
                "bid": peta_brg[t["kode"]],
                "uid": uid,
                "jenis": t["jenis"],
                "jumlah": t["jumlah"],
                "perubahan": t["perubahan"],
                "sblm": t["stok_sebelum"],
                "ssdh": t["stok_sesudah"],
                "cat": t["catatan"],
                "wkt": t["waktu"],
            }
            for t in semua_trx
        ]
        db.execute(
            text(
                """
                INSERT INTO transaksi (
                    perusahaan_id, barang_id, pengguna_id, jenis, jumlah, perubahan,
                    stok_sebelum, stok_sesudah, catatan, waktu, sumber
                )
                VALUES (
                    :p, :bid, :uid, :jenis, :jumlah, :perubahan,
                    :sblm, :ssdh, :cat, :wkt, 'app'
                )
                """
            ),
            baris_insert,
        )

        if jadwal_tutup is not None:
            db.execute(
                text(
                    """
                    INSERT INTO toko_jadwal_khusus (perusahaan_id, tanggal, buka, catatan, diubah_pada)
                    VALUES (:p, :tgl, FALSE, :cat, now())
                    ON CONFLICT (perusahaan_id, tanggal)
                    DO UPDATE SET buka = FALSE, catatan = EXCLUDED.catatan, diubah_pada = now()
                    """
                ),
                {"p": pid, "tgl": jadwal_tutup, "cat": "Tutup sementara (persiapan operasional)"},
            )

        db.commit()

    # Hapus model AutoGluon lama karena ID barang & dataset perusahaan sudah diganti baru.
    # Bila dijalankan tanpa --latih, aplikasi mulai dari mode 'Statistik' siap dilatih live saat demo.
    shutil.rmtree(prediksi_ag._jalur(pid), ignore_errors=True)
    prediksi_ag._cache.clear()
    print(
        f"[db] Perusahaan {perusahaan['nama']} ({perusahaan['kode']}, id={pid}) diperbarui: "
        f"menghapus {n_brg_lama} barang & {n_trx_lama} transaksi lama -> "
        f"memuat {len(katalog)} barang & {len(semua_trx):,} transaksi baru."
    )
    if jadwal_tutup is not None:
        print(f"[db] Jadwal khusus tutup diatur pada tanggal: {jadwal_tutup.isoformat()}")

    if latih_ag:
        print("[autogluon] Memulai pelatihan AutoGluon pada dataset baru...")
        prediksi_ag._latih(pid)
        st = prediksi_ag.status(pid)
        print(
            f"[autogluon] Selesai: model={st.get('modelTerbaik')}, "
            f"MAE={st.get('mae'):.3f}, jumlahBarang={st.get('jumlahBarang')}"
        )
    else:
        print("[autogluon] Model dikosongkan (status awal: Statistik). Siap dilatih live dari tombol aplikasi.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Bersihkan & muat retail_store_inventory.csv ke B Vent.")
    parser.add_argument("--csv", type=Path, default=CSV_BAWAAN, help="Jalur ke retail_store_inventory.csv")
    parser.add_argument("--toko", default="S001", help="Store ID yang diambil dari CSV (bawaan: S001)")
    parser.add_argument("--kode", default="JYA112", help="Kode perusahaan target di B Vent (bawaan: JYA112)")
    parser.add_argument("--hari", type=int, default=90, help="Jumlah hari terakhir yang diambil (bawaan: 90)")
    parser.add_argument(
        "--sampai",
        type=date.fromisoformat,
        default=hari_ini(),
        help="Tanggal akhir (hari ke-N) format YYYY-MM-DD (bawaan: hari ini)",
    )
    parser.add_argument(
        "--jadwal-tutup",
        type=date.fromisoformat,
        default=None,
        help="Opsional: tandai 1 tanggal tutup khusus (mis. 2026-12-18 untuk Jumat)",
    )
    parser.add_argument("--ekspor-saja", action="store_true", help="Hanya hasilkan CSV bersih di data_demo/ tanpa DB")
    parser.add_argument("--latih", action="store_true", help="Sekalian latih ulang AutoGluon setelah muat DB")
    args = parser.parse_args()

    _, katalog, semua_trx = _baca_dan_bersihkan(args.csv, args.toko, args.hari, args.sampai)
    sebaran = _ringkasan_status(katalog)
    print(f"[status] Sebaran status awal 20 produk (Statistik 7 hari): {sebaran}")

    f_brg, f_rwy = _ekspor_csv(args.sampai, katalog, semua_trx)
    print(f"[ekspor] Paket CSV tersimpan di: {f_brg} dan {f_rwy}")

    if not args.ekspor_saja:
        _muat_ke_db(args.kode, katalog, semua_trx, args.jadwal_tutup, args.latih)


if __name__ == "__main__":
    main()
