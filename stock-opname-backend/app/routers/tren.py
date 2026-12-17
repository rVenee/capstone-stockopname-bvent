from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import operasional, prediksi_ag
from ..analisis import HORIZON, MAX_HARI, analisis, hari_ini, muat_deret, rekomendasi
from ..database import get_db
from ..deps import Pengguna, pengguna_aktif
from ..helpers import ambil_barang, semua_barang
from ..izin import PENGELOLA
from ..schemas import AnalisisOut, ModelStatusOut, RingkasanOut, SaranOut

router = APIRouter(tags=["tren"])

MesinPrediksi = Literal["otomatis", "autogluon", "statistik"]


def _muat_ag(db: Session, pid: int, buka_hist: list[bool], mesin: MesinPrediksi):
    if mesin == "statistik":
        return None
    return prediksi_ag.ag_untuk(db, pid, buka_hist)


@router.get("/tren", response_model=RingkasanOut)
def ringkasan(
    hari: int = Query(7, ge=1, le=30),
    mesin: MesinPrediksi = Query("otomatis"),
    db: Session = Depends(get_db),
    u: Pengguna = Depends(pengguna_aktif),
):
    barang = semua_barang(db, u.perusahaan_id)
    penjualan, perubahan = muat_deret(db, u.perusahaan_id)
    kal = operasional.muat_kalender(db, u.perusahaan_id)
    buka_hist, buka_depan = kal.deret_buka(hari_ini(), MAX_HARI, HORIZON)
    ag = _muat_ag(db, u.perusahaan_id, buka_hist, mesin)
    daftar = [
        analisis(
            b, penjualan[int(b.id)], perubahan[int(b.id)], hari, detail=False,
            ag=ag, buka_hist=buka_hist, buka_depan=buka_depan,
        )
        for b in barang
    ]
    return RingkasanOut(
        akanHabis=sum(1 for a in daftar if a.hariHabis is not None and a.hariHabis < 7),
        menipis=sum(1 for a in daftar if a.status.urut <= 1),
        total=len(daftar),
        daftar=daftar,
    )


@router.get("/tren/model", response_model=ModelStatusOut)
def status_model(u: Pengguna = Depends(pengguna_aktif)):
    """Status mesin prediksi AutoGluon (terpasang? sudah dilatih? skor MAE)."""
    return prediksi_ag.status(u.perusahaan_id)


@router.post("/tren/model/latih", response_model=ModelStatusOut)
def latih_model(u: Pengguna = Depends(PENGELOLA)):
    """Melatih ulang AutoGluon di latar belakang (beberapa menit). Pantau lewat GET /tren/model."""
    if not prediksi_ag.terpasang():
        raise HTTPException(400, "AutoGluon belum terpasang di server (pip install autogluon.timeseries).")
    if not prediksi_ag.mulai_latih(u.perusahaan_id):
        raise HTTPException(409, "Pelatihan sedang berjalan.")
    return prediksi_ag.status(u.perusahaan_id)


@router.get("/tren/{barang_id}", response_model=AnalisisOut)
def tren_barang(
    barang_id: int,
    hari: int = Query(7, ge=1, le=30),
    mesin: MesinPrediksi = Query("otomatis"),
    db: Session = Depends(get_db),
    u: Pengguna = Depends(pengguna_aktif),
):
    b = ambil_barang(db, u.perusahaan_id, barang_id)
    if not b:
        raise HTTPException(404, "Barang tidak ditemukan")
    penjualan, perubahan = muat_deret(db, u.perusahaan_id)
    kal = operasional.muat_kalender(db, u.perusahaan_id)
    buka_hist, buka_depan = kal.deret_buka(hari_ini(), MAX_HARI, HORIZON)
    return analisis(
        b, penjualan[barang_id], perubahan[barang_id], hari, detail=True,
        ag=_muat_ag(db, u.perusahaan_id, buka_hist, mesin), pid=u.perusahaan_id,
        buka_hist=buka_hist, buka_depan=buka_depan,
    )


@router.get("/rekomendasi", response_model=list[SaranOut])
def saran_restock(
    hari: int = Query(30, ge=1, le=30),
    mesin: MesinPrediksi = Query("otomatis"),
    db: Session = Depends(get_db),
    u: Pengguna = Depends(pengguna_aktif),
):
    barang = semua_barang(db, u.perusahaan_id)
    penjualan, perubahan = muat_deret(db, u.perusahaan_id)
    kal = operasional.muat_kalender(db, u.perusahaan_id)
    buka_hist, buka_depan = kal.deret_buka(hari_ini(), MAX_HARI, HORIZON)
    return rekomendasi(
        barang, penjualan, perubahan, hari,
        _muat_ag(db, u.perusahaan_id, buka_hist, mesin),
        pid=u.perusahaan_id, buka_hist=buka_hist, buka_depan=buka_depan,
    )