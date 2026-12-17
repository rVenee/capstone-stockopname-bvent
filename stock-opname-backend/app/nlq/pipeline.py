"""Alur Chat AI: pertanyaan -> (jalur khusus restock) / SQL read-only -> eksekusi aman -> jawaban.

Fase (mengikuti AI QueryBot): generate -> validate -> execute -> (correct sekali bila gagal) -> explain.
"""
import logging
import re
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .. import analisis as ai
from .. import operasional, prediksi_ag
from ..config import settings
from ..database import engine
from ..deps import Pengguna
from ..helpers import semua_barang
from . import llm
from .validator import SqlDitolak, validasi

logger = logging.getLogger(__name__)

MAKS_PANJANG = 500
TULIS = re.compile(
    r"^\s*(?:"
    r"(?:delete\s+from|drop\s+(?:table|view|database|schema|index)|truncate\s+|update\s+\w+\s+set|insert\s+into|alter\s+table)\b"
    r"|(?:(?:tolong|coba|mohon|silakan|bantu|ai)\s+)*(?:hapus|hapuskan|delete|kosongkan|drop|truncate|update|ubah|ubahkan|reset|insert|tambah|tambahkan|masukkan|edit|ganti|gantikan|buang|alter)\b"
    r")",
    re.I,
)
REKOMENDASI = re.compile(r"\b(rekomendasi|saran)\b|perlu (di)?restock|harus (di)?restock|buatkan.*restock", re.I)
PREDIKSI_BARANG = re.compile(
    r"(\b(prediksi|diprediksi|estimasi|ramalan)\b"
    r"|\b(akan|bakal)\s+habis\b"
    r"|\bkapan\b.*\b(restock|di-?restock|habis|menipis|minimum|pesan\s+ulang|beli\s+lagi)\b"
    r"|\b(restock|habis|menipis)\b.*\bkapan\b)",
    re.I,
)
HISTORI_ATAU_EXP = re.compile(
    r"\b(terakhir|kemarin|lalu|tadi|riwayat|masuk|opname|kedaluwarsa|kadaluarsa|expired)\b",
    re.I,
)


def _gagal(teks: str) -> dict:
    return {"status": "gagal", "text": teks}


def _sel(v):
    if v is None:
        return ""
    if isinstance(v, Decimal):
        f = float(v)
        return int(f) if f.is_integer() else round(f, 2)
    if isinstance(v, (date, datetime)):
        return v.strftime("%Y-%m-%d %H:%M") if isinstance(v, datetime) else v.isoformat()
    if isinstance(v, bool):
        return "Ya" if v else "Tidak"
    if isinstance(v, (int, float)):
        return round(v, 2) if isinstance(v, float) else v
    return str(v)


def _csv(headers, rows) -> str:
    q = lambda c: '"' + str(c).replace('"', '""') + '"'
    return "\n".join(",".join(q(c) for c in r) for r in [headers, *rows])


def _tabel(headers, rows, merah=None) -> dict:
    t = {"headers": headers, "rows": rows}
    if merah is not None:
        t["merahKolom"] = merah
    return t


def jalankan_aman(perusahaan_id: int, sql: str) -> tuple[list[str], list[list]]:
    """Eksekusi hanya-baca: peran nlq_reader, transaksi READ ONLY, batas waktu, perusahaan diisi server."""
    with engine.connect() as conn:
        with conn.begin():
            conn.execute(text("SET TRANSACTION READ ONLY"))
            conn.execute(text("SET LOCAL ROLE nlq_reader"))
            conn.execute(text(f"SET LOCAL statement_timeout = {int(settings.nlq_timeout_sql_ms)}"))
            conn.execute(text("SELECT set_config('app.perusahaan_id', :p, true)"), {"p": str(int(perusahaan_id))})
            hasil = conn.execute(text(sql))
            headers = list(hasil.keys())
            rows = [[_sel(c) for c in r] for r in hasil.fetchmany(settings.nlq_maks_baris)]
    return headers, rows


def _jawaban_sql(headers, rows) -> dict:
    judul = [h.replace("_", " ").capitalize() for h in headers]
    if not rows:
        return {"status": "ok", "text": "Tidak ada data yang sesuai dengan pertanyaan itu."}
    if len(rows) == 1 and len(headers) == 1:
        return {"status": "ok", "text": f"{judul[0]}: {rows[0][0]}"}
    merah = None
    if "stok" in headers and "stok_minimum" in headers:
        merah = headers.index("stok")
    tabel = _tabel(judul, rows, merah)
    tindakan = [{"key": "csv", "label": "Ekspor CSV"}]
    if "stok_minimum" in headers:
        tindakan.insert(0, {"key": "rekomendasi", "label": "Buatkan rekomendasi restock"})
    return {
        "status": "ok", "text": f"Ditemukan {len(rows)} baris:", "tabel": tabel,
        "csv": _csv(judul, rows), "tindakan": tindakan,
    }


def _rekomendasi(db: Session, u: Pengguna) -> dict:
    barang = semua_barang(db, u.perusahaan_id)
    penjualan, perubahan = ai.muat_deret(db, u.perusahaan_id)
    kal = operasional.muat_kalender(db, u.perusahaan_id)
    buka_hist, buka_depan = kal.deret_buka(ai.hari_ini(), ai.MAX_HARI, ai.HORIZON)
    saran = ai.rekomendasi(
        barang, penjualan, perubahan, 30,
        prediksi_ag.ag_untuk(db, u.perusahaan_id, buka_hist),
        pid=u.perusahaan_id, buka_hist=buka_hist, buka_depan=buka_depan,
    )
    if not saran:
        return {"status": "ok", "text": "Semua barang masih aman, belum perlu restock."}
    rows = [[s.barang.nama, ai.angka(s.barang.stok), f"+{ai.angka(s.jumlah)} {s.barang.satuan}", s.batas, s.label]
            for s in saran[:30]]
    headers = ["Barang", "Stok", "Saran beli", "Batas pesan", "Status"]
    return {
        "status": "ok",
        "text": f"Rekomendasi restock untuk {len(saran)} barang (model prediksi permintaan, urut paling mendesak)"
                + (", 30 teratas:" if len(saran) > 30 else ":"),
        "tabel": _tabel(headers, rows, 1),
        "csv": _csv(headers, rows),
        "tindakan": [{"key": "csv", "label": "Ekspor CSV"}],
    }


def _kapan(db: Session, u: Pengguna, q: str) -> dict | None:
    ql = q.lower()
    kata = set(re.findall(r"[a-z0-9]+", ql))
    semua = semua_barang(db, u.perusahaan_id)

    eksak = [b for b in semua if b.nama.lower() in ql]
    if eksak:
        eksak.sort(key=lambda b: len(b.nama), reverse=True)
        teratas = len(eksak[0].nama)
        cocok = [b for b in eksak if len(b.nama) == teratas][:3]
    else:
        kandidat = []
        for b in semua:
            tokens = re.findall(r"[a-z0-9]+", b.nama.lower())
            if not tokens:
                continue
            cocok_token = [
                t for i, t in enumerate(tokens)
                if t in kata and (i == 0 or len(t) >= 3)
            ]
            if cocok_token:
                kandidat.append((len(cocok_token), b))
        if not kandidat:
            return None
        skor_maks = max(s for s, _ in kandidat)
        cocok = [b for s, b in kandidat if s == skor_maks][:3]

    penjualan, perubahan = ai.muat_deret(db, u.perusahaan_id)
    kal = operasional.muat_kalender(db, u.perusahaan_id)
    buka_hist, buka_depan = kal.deret_buka(ai.hari_ini(), ai.MAX_HARI, ai.HORIZON)
    ag = prediksi_ag.ag_untuk(db, u.perusahaan_id, buka_hist)
    teks = []
    for b in cocok:
        a = ai.analisis(
            b, penjualan[int(b.id)], perubahan[int(b.id)], 14, True, ag,
            pid=u.perusahaan_id, buka_hist=buka_hist, buka_depan=buka_depan,
        )
        if a.penjelasan:
            teks.append(a.penjelasan)
    if not teks:
        return None
    return {"status": "ok", "text": "\n\n".join(teks), "tindakan": [{"key": "rekomendasi", "label": "Rekomendasi restock"}]}


def tanya(db: Session, u: Pengguna, pertanyaan: str) -> dict:
    q = (pertanyaan or "").strip()
    if not q:
        return _gagal("Silakan ketik pertanyaan tentang stok.")
    if len(q) > MAKS_PANJANG:
        return _gagal(f"Pertanyaan terlalu panjang (maksimal {MAKS_PANJANG} karakter).")

    if TULIS.search(q):
        return {"status": "ditolak",
                "text": "Maaf, saya hanya boleh membaca data (SELECT). Permintaan mengubah atau menghapus data "
                        "diblokir demi keamanan. Gunakan menu Daftar Barang atau Transaksi Stok untuk mengubah data."}

    if REKOMENDASI.search(q):
        return _rekomendasi(db, u)
    if PREDIKSI_BARANG.search(q) and not HISTORI_ATAU_EXP.search(q):
        r = _kapan(db, u, q)
        if r:
            return r

    sql_lama = galat = None
    for percobaan in range(2):
        try:
            mentah = llm.hasilkan_sql(q, galat, sql_lama)
        except llm.LlmGagal:
            return _gagal("Model AI belum dapat dihubungi. Pastikan Ollama berjalan di komputer server, lalu coba lagi.")
        if mentah == "TIDAK_BISA":
            return _gagal("Maaf, pertanyaan itu belum bisa dijawab dari data stok. Coba tanyakan tentang stok, "
                          "penjualan, transaksi, atau hasil opname.")
        try:
            sql = validasi(mentah, settings.nlq_maks_baris)
        except SqlDitolak as e:
            if percobaan == 0 and not re.match(r"\s*(delete|drop|update|insert|truncate|alter)\b", mentah, re.I):
                sql_lama, galat = mentah, str(e)
                continue
            logger.warning("NLQ SQL ditolak (perusahaan=%s): %s | sql=%s", u.perusahaan_id, e, mentah)
            return {
                "status": "ditolak",
                "text": "Permintaan diblokir oleh sistem keamanan. Chat AI hanya diizinkan membaca data stok yang tersedia (SELECT).",
            }
        try:
            headers, rows = jalankan_aman(u.perusahaan_id, sql)
        except SQLAlchemyError as e:
            sql_lama, galat = sql, str(getattr(e, "orig", e)).splitlines()[0]
            continue
        logger.info("NLQ SQL dieksekusi (perusahaan=%s): %s", u.perusahaan_id, sql)
        return _jawaban_sql(headers, rows)
    logger.warning("NLQ SQL gagal (perusahaan=%s): %s | sql=%s", u.perusahaan_id, galat, sql_lama)
    return {"status": "gagal", "text": "Maaf, saya belum berhasil membuat query yang tepat. Coba ubah kalimat pertanyaannya."}
