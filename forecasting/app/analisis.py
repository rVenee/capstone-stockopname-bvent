import math
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import text
from sqlalchemy.orm import Session

from . import penalaran
from .ramalan import ramal
from .schemas import AnalisisOut, BarangOut, SaranOut, StatusOut, TitikPrediksi

ZONA = ZoneInfo("Asia/Jakarta")
MAX_HARI = 30
HORIZON = 60     # hari ke depan yang diramal (untuk menghitung kapan stok habis / menyentuh minimum)
LEAD = 3         # asumsi waktu tunggu pemasok (hari)
COVER = 14       # stok baru sebaiknya cukup untuk sekian hari setelah barang tiba
Z_AMAN = 1.28    # faktor stok pengaman (~90% tingkat layanan)
BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]


def hari_ini():
    return datetime.now(ZONA).date()


def tanggal_depan(n: int) -> str:
    d = hari_ini() + timedelta(days=n)
    return f"{d.day} {BULAN[d.month - 1]}"


def angka(x: float) -> str:
    x = float(x)
    return str(int(x)) if x.is_integer() else f"{x:.2f}".rstrip("0").rstrip(".")


def bulat_js(x: float) -> int:
    """Pembulatan seperti Math.round di JavaScript (0.5 ke atas)."""
    return int(math.floor(x + 0.5))


def rata(a: list[float]) -> float:
    return sum(a) / len(a) if a else 0.0


def muat_deret(db: Session, pid: int, n_hari: int = MAX_HARI):
    """Mengembalikan (penjualan, perubahan) per barang untuk `n_hari` hari terakhir.
    Indeks terakhir = hari ini."""
    awal = hari_ini() - timedelta(days=n_hari - 1)
    penjualan: dict[int, list[float]] = defaultdict(lambda: [0.0] * n_hari)
    perubahan: dict[int, list[float]] = defaultdict(lambda: [0.0] * n_hari)

    rows = db.execute(
        text("SELECT barang_id, tanggal, terjual FROM penjualan_harian WHERE perusahaan_id = :p AND tanggal >= :a"),
        {"p": pid, "a": awal},
    ).all()
    for barang_id, tanggal, terjual in rows:
        i = (tanggal - awal).days
        if 0 <= i < n_hari:
            penjualan[barang_id][i] = float(terjual)

    rows = db.execute(
        text(
            """
            SELECT barang_id, (waktu AT TIME ZONE 'Asia/Jakarta')::date AS tanggal, SUM(perubahan)
            FROM transaksi
            WHERE perusahaan_id = :p AND sumber = 'app' AND (waktu AT TIME ZONE 'Asia/Jakarta')::date >= :a
            GROUP BY barang_id, (waktu AT TIME ZONE 'Asia/Jakarta')::date
            """
        ),
        {"p": pid, "a": awal},
    ).all()
    for barang_id, tanggal, total in rows:
        i = (tanggal - awal).days
        if 0 <= i < n_hari:
            perubahan[barang_id][i] = float(total)

    return penjualan, perubahan


def tentukan_status(b: BarangOut, hari_min: float | None) -> StatusOut:
    if b.stok < b.stokMin:
        return StatusOut(label="Restock", variant="danger", urut=0)
    if hari_min is not None and hari_min <= 7:
        return StatusOut(label="Segera", variant="warning", urut=1)
    if hari_min is not None and hari_min <= 10:
        return StatusOut(label="Pantau", variant="info", urut=2)
    return StatusOut(label="Aman", variant="success", urut=3)


# ------------------------------------------------------------------ inti perhitungan

@dataclass
class _Hasil:
    b: BarangOut
    hari: int
    r: float             # rata-rata penjualan harian pada jendela `hari` (hari buka)
    tren: int            # % perubahan 7 hari buka terakhir vs 7 hari buka sebelumnya
    nama: str            # nama model yang dipakai
    mae: float | None    # galat uji (unit/hari) bila ada
    cum: list[float]     # cum[i] = total permintaan yang diperkirakan dalam i hari ke depan
    sd: list[float]      # sd[i] = simpangan baku permintaan kumulatif i hari ke depan
    ada_tutup: bool = False


def _hari_capai(cum: list[float], target: float) -> float | None:
    """Berapa hari (pecahan) sampai permintaan kumulatif mencapai `target`. None bila > horizon."""
    if target <= 0:
        return 0.0
    for i in range(1, len(cum)):
        if cum[i] >= target:
            sel = cum[i] - cum[i - 1]
            return (i - 1) + (target - cum[i - 1]) / sel if sel > 0 else float(i)
    return None


def _hitung(
    b: BarangOut,
    sales: list[float],
    hari: int,
    ag: dict | None = None,
    buka_hist: list[bool] | None = None,
    buka_depan: list[bool] | None = None,
) -> _Hasil:
    aktif = [True] * len(sales) if buka_hist is None else [bool(on) or (v > 0) for v, on in zip(sales, buka_hist)]
    win_aktif = [v for v, on in zip(sales[-hari:], aktif[-hari:]) if on]
    semua_aktif = [v for v, on in zip(sales, aktif) if on]
    r = rata(win_aktif) if win_aktif else rata(semua_aktif)
    last7, prev7 = rata(semua_aktif[-7:]), rata(semua_aktif[-14:-7])
    tren = bulat_js(((last7 - prev7) / prev7) * 100) if prev7 > 0 else 0
    ada_tutup = not all(aktif[-hari:])

    item = ag["item"].get(int(b.id)) if ag else None
    if item is not None:
        # AutoGluon: mean = perkiraan, (q0.9 - q0.1)/2.563 = simpangan baku harian.
        # Setelah hari ke-7 dipakai rata-rata 7 hari prediksi (level mingguan).
        n = len(item.fc)
        fc = item.fc + [rata(item.fc)] * (HORIZON - n)
        sd_hari = [(h - l) / 2.563 for l, h in zip(item.q10, item.q90)]
        sd_hari += [rata(sd_hari)] * (HORIZON - n)
        if buka_depan is not None:
            fc = [v if on else 0.0 for v, on in zip(fc, buka_depan)]
            sd_hari = [s if on else 0.0 for s, on in zip(sd_hari, buka_depan)]
        nama, mae = f"AutoGluon ({ag['meta'][0]})", item.mae
    else:
        ram = ramal(sales, hari_ini(), HORIZON, buka_hist=buka_hist, buka_depan=buka_depan)
        fc = ram.fc
        sd_hari = [ram.sigma if (buka_depan is None or buka_depan[k]) else 0.0 for k in range(HORIZON)]
        nama, mae = ram.nama, ram.mae
    cum, sd, var = [0.0], [0.0], 0.0
    for v, s_ in zip(fc, sd_hari):
        cum.append(cum[-1] + v)
        var += s_ * s_
        sd.append(math.sqrt(var))
    return _Hasil(b, hari, r, tren, nama, mae, cum, sd, ada_tutup)


def _penjelasan(h: _Hasil, hari_min: float | None) -> str:
    b, r, tren = h.b, h.r, h.tren
    arah = "naik" if tren >= 5 else "turun" if tren <= -5 else "relatif stabil"
    pembanding = "7 hari buka sebelumnya" if h.ada_tutup else "7 hari sebelumnya"
    detail = f", {'+' if tren > 0 else ''}{tren}% dibanding {pembanding}" if abs(tren) >= 5 else ""
    if b.stok < b.stokMin:
        sisa = "stok saat ini sudah di bawah minimum, sebaiknya segera restock"
    elif hari_min is not None and hari_min <= 60:
        sisa = f"stok diperkirakan menyentuh minimum pada {tanggal_depan(math.ceil(hari_min))}"
    else:
        sisa = "stok diperkirakan masih aman dalam waktu dekat"
    unit_hari = f"{b.satuan}/hari buka" if h.ada_tutup else f"{b.satuan}/hari"
    teks = f"Penjualan {b.nama} {arah} (rata-rata ±{r:.1f} {unit_hari}{detail}); {sisa}."
    if h.mae is not None:
        teks += f" Prediksi memakai model {h.nama} (MAE uji ±{h.mae:.1f} {b.satuan}/hari)."
    elif h.r > 0:
        teks += f" Prediksi memakai {h.nama.lower()}."
    return teks


def _ke_analisis(h: _Hasil, net: list[float] | None, detail: bool) -> AnalisisOut:
    b, hari = h.b, h.hari
    hari_habis = _hari_capai(h.cum, b.stok)
    hari_min = _hari_capai(h.cum, b.stok - b.stokMin)

    prediksi: list[TitikPrediksi] = []
    for k in range(1, hari + 1):
        mid = max(0.0, b.stok - h.cum[k])
        d = Z_AMAN * h.sd[k]
        prediksi.append(TitikPrediksi(mid=mid, low=max(0.0, mid - d), high=min(b.stok, mid + d)))

    out = AnalisisOut(
        barang=b, hari=hari, rata=h.r, trenPersen=h.tren,
        hariHabis=hari_habis, hariMin=hari_min,
        stokAkhir=prediksi[-1].mid if prediksi else b.stok,
        status=tentukan_status(b, hari_min),
    )
    if detail:
        stok_harian = [0.0] * MAX_HARI
        stok_harian[-1] = b.stok
        net = net or [0.0] * MAX_HARI
        for i in range(MAX_HARI - 1, 0, -1):
            stok_harian[i - 1] = stok_harian[i] - net[i]
        out.riwayat = [round(v, 1) for v in stok_harian[-hari:]]
        out.prediksi = prediksi
        out.penjelasan = _penjelasan(h, hari_min)
    return out


def _batas_pesan(a: AnalisisOut) -> str:
    if a.status.urut == 0:
        hari_batas = min(2, max(1, math.floor(a.hariHabis if a.hariHabis is not None else 1)))
        return tanggal_depan(hari_batas)
    hm = a.hariMin if a.hariMin is not None else 1
    return tanggal_depan(max(1, math.floor(hm)))


def analisis(
    b: BarangOut,
    sales: list[float],
    net: list[float],
    hari: int,
    detail: bool,
    ag: dict | None = None,
    pid: int | None = None,
    buka_hist: list[bool] | None = None,
    buka_depan: list[bool] | None = None,
) -> AnalisisOut:
    h = _hitung(b, sales, hari, ag, buka_hist=buka_hist, buka_depan=buka_depan)
    out = _ke_analisis(h, net, detail)
    if detail and pid is not None and out.status.urut <= 2:
        jumlah = jumlah_restock(h)
        batas = _batas_pesan(out)
        hari_buka_7 = sum(1 for on in buka_depan[:7] if on) if buka_depan is not None else 7
        teks = penalaran.sinkron(pid, int(b.id), _fakta(out, h, jumlah, batas, hari_buka_7))
        if teks:
            ekor = f" Prediksi memakai model {h.nama}" + (f" (MAE uji ±{h.mae:.1f} {b.satuan}/hari)." if h.mae is not None else ".")
            out.penjelasan = teks + ekor
    return out


def _fakta(a: AnalisisOut, h: _Hasil, jumlah: int, batas: str, hari_buka_7: int = 7) -> dict:
    """Angka-angka dari mesin prediksi yang boleh dipakai LLM untuk menulis alasan."""
    b = a.barang
    per_hari = (h.cum[7] / hari_buka_7) if hari_buka_7 > 0 else h.r
    f = {
        "nama": b.nama, "satuan": b.satuan, "stok": float(b.stok), "stok_minimum": float(b.stokMin),
        "perkiraan_per_hari": round(per_hari, 1), "jumlah_disarankan": jumlah,
        "batas_pesan": batas, "status": a.status.label,
    }
    if a.hariMin is not None and b.stok >= b.stokMin:
        f["hari_ke_minimum"] = math.ceil(a.hariMin)
    if a.hariHabis is not None:
        f["hari_ke_habis"] = math.ceil(a.hariHabis)
    if abs(a.trenPersen) >= 5:
        f["tren_persen"] = a.trenPersen
        f["arah_tren"] = "naik" if a.trenPersen > 0 else "turun"
    return f


def _bulatkan(n: float) -> int:
    return max(1, math.ceil(n)) if n <= 10 else math.ceil(n / 5) * 5


def jumlah_restock(h: _Hasil) -> int:
    """Jumlah pesan = kebutuhan selama (waktu tunggu + cakupan) + stok pengaman - stok sekarang.
    Stok pengaman = yang terbesar antara stok minimum yang diatur pengguna dan z·σ·√(waktu)."""
    t = LEAD + COVER
    pengaman = max(h.b.stokMin, Z_AMAN * h.sd[t])
    return _bulatkan(h.cum[t] + pengaman - h.b.stok)


def rekomendasi(
    barang: list[BarangOut],
    penjualan,
    perubahan,
    hari: int,
    ag: dict | None = None,
    pid: int | None = None,
    buka_hist: list[bool] | None = None,
    buka_depan: list[bool] | None = None,
) -> list[SaranOut]:
    kandidat = []
    for b in barang:
        h = _hitung(b, penjualan[int(b.id)], hari, ag, buka_hist=buka_hist, buka_depan=buka_depan)
        a = _ke_analisis(h, None, False)
        if a.status.urut <= 2:
            kandidat.append((a, h))
    kandidat.sort(key=lambda x: (x[0].status.urut, x[0].hariMin if x[0].hariMin is not None else 1e9))

    hari_buka_7 = sum(1 for on in buka_depan[:7] if on) if buka_depan is not None else 7
    saran: list[SaranOut] = []
    fakta_ai: list[tuple[int, dict]] = []
    for a, h in kandidat:
        b = a.barang
        jumlah = jumlah_restock(h)
        naik_turun = (
            f"; tren {'naik' if a.trenPersen > 0 else 'turun'} {abs(a.trenPersen)}%"
            if abs(a.trenPersen) >= 5 else ""
        )
        per_hari = (h.cum[7] / hari_buka_7) if hari_buka_7 > 0 else h.r
        unit_hari = f"{b.satuan}/hari buka" if h.ada_tutup else f"{b.satuan}/hari"
        model = f" Perkiraan permintaan ±{per_hari:.1f} {unit_hari} ({h.nama})."

        batas = _batas_pesan(a)
        if a.status.urut == 0:
            hh = max(1, math.ceil(a.hariHabis)) if a.hariHabis is not None else None
            alasan = (
                f"Stok {angka(b.stok)} sudah di bawah minimum ({angka(b.stokMin)})"
                + (f"; diprediksi habis dalam {hh} hari" if hh else "")
                + naik_turun + "." + model
            )
            label, variant = "Mendesak", "danger"
        elif a.status.urut == 1:
            hm = a.hariMin if a.hariMin is not None else 1
            alasan = (
                f"Diprediksi menyentuh stok minimum dalam {math.ceil(hm)} hari{naik_turun}." + model
            )
            label, variant = "Segera", "warning"
        else:
            hm = a.hariMin if a.hariMin is not None else 1
            alasan = (
                f"Stok masih aman, namun diperkirakan menyentuh minimum dalam {math.ceil(hm)} hari{naik_turun}." + model
            )
            label, variant = "Pantau", "info"

        fakta_ai.append((int(b.id), _fakta(a, h, jumlah, batas, hari_buka_7)))
        saran.append(SaranOut(
            barang=b, jumlah=jumlah, batas=batas, label=label,
            variant=variant, alasan=alasan, rata=a.rata,
        ))

    if pid is not None and saran:
        teks_ai = penalaran.banyak(pid, fakta_ai)       # tidak memblokir: yang belum siap memakai template
        for sr in saran:
            t = teks_ai.get(int(sr.barang.id))
            if t:
                sr.alasan = t
    return saran
