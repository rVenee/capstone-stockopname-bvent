"""Pengaturan status operasional (buka/tutup hari ini, libur rutin mingguan, dan jadwal tanggal khusus)."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import operasional
from ..database import get_db
from ..deps import Pengguna, pengguna_aktif
from ..izin import PENGELOLA
from ..schemas import (
    JadwalKhususOut,
    StatusTokoOut,
    TokoHariIniIn,
    TokoHariRutinIn,
    TokoJadwalIn,
)

router = APIRouter(prefix="/toko", tags=["toko"])


def _status_out(db: Session, pid: int) -> StatusTokoOut:
    tgl = operasional.hari_ini()
    kal = operasional.muat_kalender(db, pid, tgl - timedelta(days=30), tgl + timedelta(days=365))
    buka, alasan = kal.info_hari(tgl)
    return StatusTokoOut(
        tanggalHariIni=tgl.isoformat(),
        bukaHariIni=buka,
        alasanHariIni=alasan,
        hariTutupMingguan=sorted(kal.hari_tutup),
        jadwalKhusus=[JadwalKhususOut(**g) for g in operasional.kelompokkan_jadwal(kal.khusus)],
    )


def _upsert_tanggal(db: Session, pid: int, tgl: date, buka: bool, catatan: str) -> None:
    db.execute(
        text(
            """
            INSERT INTO toko_jadwal_khusus (perusahaan_id, tanggal, buka, catatan, diubah_pada)
            VALUES (:p, :t, :b, :c, now())
            ON CONFLICT (perusahaan_id, tanggal)
            DO UPDATE SET buka = EXCLUDED.buka, catatan = EXCLUDED.catatan, diubah_pada = now()
            """
        ),
        {"p": pid, "t": tgl, "b": buka, "c": catatan},
    )


@router.get("/status", response_model=StatusTokoOut)
def status_toko(db: Session = Depends(get_db), u: Pengguna = Depends(pengguna_aktif)):
    """Status buka/tutup toko hari ini beserta jadwal rutin dan tanggal khusus."""
    return _status_out(db, u.perusahaan_id)


@router.post("/hari-ini", response_model=StatusTokoOut)
def atur_hari_ini(data: TokoHariIniIn, db: Session = Depends(get_db), u: Pengguna = Depends(PENGELOLA)):
    """Mengubah status buka/tutup toko untuk hari ini (1 klik)."""
    tgl = operasional.hari_ini()
    kal = operasional.muat_kalender(db, u.perusahaan_id, tgl, tgl)
    rutin_buka = tgl.weekday() not in kal.hari_tutup
    cat = data.catatan.strip()[:200]

    if data.buka == rutin_buka and not cat:
        db.execute(
            text("DELETE FROM toko_jadwal_khusus WHERE perusahaan_id = :p AND tanggal = :t"),
            {"p": u.perusahaan_id, "t": tgl},
        )
    else:
        _upsert_tanggal(db, u.perusahaan_id, tgl, data.buka, cat)

    db.commit()
    return _status_out(db, u.perusahaan_id)


@router.put("/hari-rutin", response_model=StatusTokoOut)
def atur_hari_rutin(data: TokoHariRutinIn, db: Session = Depends(get_db), u: Pengguna = Depends(PENGELOLA)):
    """Mengatur hari libur rutin mingguan (0=Senin .. 6=Minggu)."""
    for h in data.hariTutup:
        if h < 0 or h > 6:
            raise HTTPException(422, "Nilai hari harus berada di rentang 0 (Senin) hingga 6 (Minggu).")
    unik = sorted(set(data.hariTutup))
    if len(unik) >= 7:
        raise HTTPException(
            422,
            "Toko tidak boleh dijadwalkan tutup rutin 7 hari penuh. Gunakan jadwal tanggal khusus untuk libur panjang.",
        )

    db.execute(
        text("UPDATE perusahaan SET hari_tutup = CAST(:h AS smallint[]) WHERE id = :p"),
        {"h": unik, "p": u.perusahaan_id},
    )
    db.commit()
    return _status_out(db, u.perusahaan_id)


@router.post("/jadwal", response_model=StatusTokoOut)
def tambah_jadwal(data: TokoJadwalIn, db: Session = Depends(get_db), u: Pengguna = Depends(PENGELOLA)):
    """Menambah atau memperbarui jadwal buka/tutup khusus (bisa rentang tanggal & menyusul masa lalu)."""
    mulai = data.mulai
    selesai = data.selesai or data.mulai
    if selesai < mulai:
        raise HTTPException(422, "Tanggal selesai tidak boleh sebelum tanggal mulai.")
    if (selesai - mulai).days > 90:
        raise HTTPException(422, "Rentang jadwal maksimal 90 hari sekali input.")

    tgl_kini = operasional.hari_ini()
    if mulai < tgl_kini - timedelta(days=30) or selesai > tgl_kini + timedelta(days=365):
        raise HTTPException(422, "Tanggal harus dalam rentang 30 hari terakhir hingga 1 tahun ke depan.")

    cat = data.catatan.strip()[:200]
    tgl = mulai
    while tgl <= selesai:
        _upsert_tanggal(db, u.perusahaan_id, tgl, data.buka, cat)
        tgl += timedelta(days=1)

    db.commit()
    return _status_out(db, u.perusahaan_id)


@router.delete("/jadwal", response_model=StatusTokoOut)
def hapus_jadwal(
    mulai: date = Query(...),
    selesai: date | None = Query(default=None),
    db: Session = Depends(get_db),
    u: Pengguna = Depends(PENGELOLA),
):
    """Menghapus jadwal khusus pada tanggal atau rentang tanggal tertentu."""
    akhir = selesai or mulai
    if akhir < mulai:
        raise HTTPException(422, "Tanggal selesai tidak boleh sebelum tanggal mulai.")
    db.execute(
        text("DELETE FROM toko_jadwal_khusus WHERE perusahaan_id = :p AND tanggal BETWEEN :m AND :s"),
        {"p": u.perusahaan_id, "m": mulai, "s": akhir},
    )
    db.commit()
    return _status_out(db, u.perusahaan_id)
