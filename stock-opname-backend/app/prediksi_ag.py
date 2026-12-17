"""Mesin prediksi AutoGluon TimeSeriesPredictor (mid / low=q0.1 / high=q0.9 + skor MAE).

Alur:
  1. latih(pid)  -> data penjualan harian 30 hari per barang, 7 hari terakhir disisihkan untuk uji.
                    Model meramal 14 hari ke depan; skor MAE dihitung pada 7 hari uji pertama.
                    AutoGluon melatih beberapa model (ETS, Theta, Tabular, dst.) lalu memilih yang
                    MAE-nya terkecil. Skor MAE + prediksi per barang disimpan di models/ag_<id>/.
  2. ag_untuk(db, pid) -> dipanggil analisis.py. Mengembalikan prediksi hari ini (di-cache per hari).
                    Bila AutoGluon belum terpasang / belum dilatih -> None, dan analisis.py otomatis
                    memakai model statistik bawaan (app/ramalan.py) sehingga aplikasi tetap jalan.

Pelatihan LAMA (menit), jadi dijalankan di latar belakang lewat POST /tren/model/latih,
bukan di dalam permintaan GET /tren.
"""
from __future__ import annotations

import importlib.util
import json
import shutil
import threading
import time
from dataclasses import dataclass
from datetime import timedelta
from pathlib import Path

from sqlalchemy import text

from . import operasional
from .analisis import hari_ini, muat_deret
from .database import SessionLocal
from .helpers import semua_barang

PANJANG = 14            # horizon prediksi AutoGluon (hari)
HOLDOUT = 7             # hari terakhir yang disisihkan untuk menghitung MAE
HARI_LATIH_MAKS = 90    # batas maksimum riwayat harian yang dimuat untuk melatih AutoGluon
MIN_LATIH_OBS = 1 + PANJANG  # 15 observasi minimal train_data untuk 1 jendela validasi
KUANTIL = [0.1, 0.5, 0.9]
BATAS_WAKTU = 600       # detik, batas waktu pelatihan
FOLDER = Path("models")

_status: dict[int, dict] = {}
_cache: dict[int, tuple[object, dict]] = {}
_kunci = threading.Lock()


@dataclass
class ItemAG:
    fc: list[float]      # rata-rata prediksi per hari (PANJANG hari ke depan)
    q10: list[float]
    q90: list[float]
    mae: float | None    # MAE barang ini pada 7 hari uji


def terpasang() -> bool:
    return importlib.util.find_spec("autogluon") is not None and importlib.util.find_spec("autogluon.timeseries") is not None


def _jalur(pid: int) -> Path:
    return FOLDER / f"ag_{pid}"


def status(pid: int) -> dict:
    s = dict(_status.get(pid, {"status": "belum", "pesan": ""}))
    h = _muat_json(pid)
    s["tersedia"] = terpasang()
    s["terlatih"] = h is not None
    if h:
        s.update(dilatih=h["dilatih"], mae=h["mae"], modelTerbaik=h["model"], jumlahBarang=len(h["item"]))
    return s


# ---------------------------------------------------------------- data

def _rentang_hari_data(db, pid: int) -> int:
    """Jumlah hari kalender dari penjualan pertama perusahaan hingga hari ini (maks HARI_LATIH_MAKS)."""
    min_tgl = db.execute(
        text("SELECT MIN(tanggal) FROM penjualan_harian WHERE perusahaan_id = :p"),
        {"p": pid},
    ).scalar()
    if min_tgl is None:
        return 0
    return min(HARI_LATIH_MAKS, max(1, (hari_ini() - min_tgl).days + 1))


def _opsi_validasi(n_obs: int) -> dict:
    """Pilih parameter validasi adaptif agar panjang deret latih 15-28 hari tetap dapat dilatih."""
    if n_obs >= 29:
        return {}
    if n_obs >= 22:
        return {"num_val_windows": 2, "val_step_size": 7}
    return {"num_val_windows": 1}


def _bangun_df(penjualan: dict, ids: list[int], n_hari: int, buka_hist: list[bool] | None = None):
    import pandas as pd

    akhir = hari_ini()
    tgl = [akhir - timedelta(days=n_hari - 1 - i) for i in range(n_hari)]
    baris = []
    for i in ids:
        seri = penjualan[i]
        aktif = [
            float(v) for idx, v in enumerate(seri)
            if buka_hist is None or buka_hist[idx] or float(v) > 0
        ]
        rata_buka = (sum(aktif) / len(aktif)) if aktif else 0.0
        for idx, (t, v) in enumerate(zip(tgl, seri)):
            val = float(v)
            if buka_hist is not None and not buka_hist[idx] and val == 0.0:
                val = rata_buka
            baris.append({"item_id": str(i), "timestamp": pd.Timestamp(t), "target": val})
    return pd.DataFrame(baris)


# ---------------------------------------------------------------- pelatihan

def _latih(pid: int) -> None:
    from autogluon.timeseries import TimeSeriesDataFrame, TimeSeriesPredictor

    db = SessionLocal()
    try:
        n_hari = _rentang_hari_data(db, pid)
        min_hari = MIN_LATIH_OBS + HOLDOUT
        if n_hari < min_hari:
            raise RuntimeError(
                f"Riwayat transaksi barang keluar baru mencakup {n_hari} hari "
                f"(minimal {min_hari} hari untuk melatih AutoGluon, ideal >= 36 hari). "
                "Sistem tetap memakai model statistik bawaan."
            )
        penjualan, _ = muat_deret(db, pid, n_hari=n_hari)
        ids = [int(b.id) for b in semua_barang(db, pid)]
        kal = operasional.muat_kalender(db, pid)
        buka_hist, _ = kal.deret_buka(hari_ini(), n_hari, PANJANG)
    finally:
        db.close()
    aktif = [i for i in ids if sum(penjualan[i]) > 0]          # barang tanpa penjualan -> prediksi 0
    if len(aktif) < 2:
        raise RuntimeError("Data penjualan terlalu sedikit untuk dilatih (butuh minimal 2 barang dengan penjualan).")

    data = TimeSeriesDataFrame.from_data_frame(
        _bangun_df(penjualan, aktif, n_hari, buka_hist), id_column="item_id", timestamp_column="timestamp")
    latih = data.slice_by_timestep(None, -HOLDOUT)               # sisihkan 7 hari terakhir untuk uji
    n_obs = n_hari - HOLDOUT
    fit_kwargs = _opsi_validasi(n_obs)

    jalur = _jalur(pid)
    arsip_json = jalur / "hasil.json"
    cadangan = arsip_json.read_bytes() if arsip_json.exists() else None
    shutil.rmtree(jalur, ignore_errors=True)
    try:
        predictor = TimeSeriesPredictor(
            prediction_length=PANJANG, target="target", eval_metric="MAE",
            quantile_levels=KUANTIL, freq="D", path=str(jalur), verbosity=1, log_to_file=False,
        ).fit(latih, presets="fast_training", time_limit=BATAS_WAKTU, **fit_kwargs)

        model = predictor.model_best

        # MAE (rata-rata |prediksi median - nyata|) pada 7 hari uji, per barang lalu rata-rata seluruh barang
        uji = predictor.predict(latih)["0.5"]                          # 14 hari dari akhir data latih
        nyata = data.slice_by_timestep(-HOLDOUT, None)["target"]
        per_item = {}
        for i in aktif:
            p = uji.loc[str(i)].to_numpy()[:HOLDOUT]
            a = nyata.loc[str(i)].to_numpy()
            per_item[i] = float(abs(p - a).mean())
        mae = sum(per_item.values()) / len(per_item)

        hasil = _prediksi(predictor, data, aktif, ids, per_item)
        _simpan_json(pid, mae, model, hasil)
    except Exception:
        shutil.rmtree(jalur, ignore_errors=True)
        if cadangan is not None:
            jalur.mkdir(parents=True, exist_ok=True)
            arsip_json.write_bytes(cadangan)
        raise

    with _kunci:
        _cache[pid] = (hari_ini(), hasil)


def _prediksi(predictor, data, aktif, semua_id, mae_item) -> dict[int, ItemAG]:
    pred = predictor.predict(data)
    hasil: dict[int, ItemAG] = {}
    for i in aktif:
        p = pred.loc[str(i)]
        hasil[i] = ItemAG(
            fc=[max(0.0, float(v)) for v in p["mean"]],
            q10=[max(0.0, float(v)) for v in p["0.1"]],
            q90=[max(0.0, float(v)) for v in p["0.9"]],
            mae=mae_item.get(i),
        )
    for i in semua_id:
        hasil.setdefault(i, ItemAG([0.0] * PANJANG, [0.0] * PANJANG, [0.0] * PANJANG, 0.0))
    return hasil


def mulai_latih(pid: int) -> bool:
    """Menjalankan pelatihan di thread latar belakang. False bila sedang berjalan."""
    with _kunci:
        if _status.get(pid, {}).get("status") == "berjalan":
            return False
        _status[pid] = {"status": "berjalan", "pesan": "Pelatihan AutoGluon berjalan…", "mulai": time.time()}

    def kerja():
        try:
            if not terpasang():
                raise RuntimeError("AutoGluon belum terpasang. Jalankan: pip install autogluon.timeseries")
            _latih(pid)
            _status[pid] = {"status": "selesai", "pesan": "Pelatihan selesai."}
        except Exception as e:                                    # noqa: BLE001
            _status[pid] = {"status": "gagal", "pesan": str(e)[:300]}

    threading.Thread(target=kerja, daemon=True).start()
    return True


# ---------------------------------------------------------------- penyimpanan & pemakaian

def _simpan_json(pid: int, mae: float, model: str, hasil: dict[int, ItemAG]) -> None:
    _jalur(pid).mkdir(parents=True, exist_ok=True)
    (_jalur(pid) / "hasil.json").write_text(json.dumps({
        "dilatih": hari_ini().isoformat(), "mae": mae, "model": model,
        "item": {str(i): [h.fc, h.q10, h.q90, h.mae] for i, h in hasil.items()},
    }), encoding="utf-8")


def _muat_json(pid: int) -> dict | None:
    f = _jalur(pid) / "hasil.json"
    if not f.exists():
        return None
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _dari_json(h: dict) -> dict[int, ItemAG]:
    return {int(i): ItemAG(v[0], v[1], v[2], v[3]) for i, v in h["item"].items()}


def ag_untuk(db, pid: int, buka_hist: list[bool] | None = None) -> dict | None:
    """Prediksi AutoGluon untuk perusahaan ini, atau None -> analisis.py memakai model statistik.
    Hasil mencakup kunci khusus 'meta' = (nama_model, mae_global)."""
    h = _muat_json(pid)
    if h is None:
        return None
    with _kunci:
        c = _cache.get(pid)
    if c and c[0] == hari_ini():
        item = c[1]
    else:
        item = None
        if terpasang():                                            # segarkan prediksi memakai data terbaru
            try:
                from autogluon.timeseries import TimeSeriesDataFrame, TimeSeriesPredictor
                n_hari = max(MIN_LATIH_OBS, _rentang_hari_data(db, pid))
                penjualan, _ = muat_deret(db, pid, n_hari=n_hari)
                ids = [int(b.id) for b in semua_barang(db, pid)]
                aktif = [i for i in ids if sum(penjualan[i]) > 0]
                if aktif:
                    buka_hist_ag = buka_hist
                    if buka_hist_ag is None or len(buka_hist_ag) != n_hari:
                        kal = operasional.muat_kalender(db, pid)
                        buka_hist_ag, _ = kal.deret_buka(hari_ini(), n_hari, PANJANG)
                    data = TimeSeriesDataFrame.from_data_frame(
                        _bangun_df(penjualan, aktif, n_hari, buka_hist_ag),
                        id_column="item_id", timestamp_column="timestamp",
                    )
                    lama = _dari_json(h)
                    item = _prediksi(TimeSeriesPredictor.load(str(_jalur(pid))), data, aktif, ids,
                                     {i: v.mae for i, v in lama.items()})
                    with _kunci:
                        _cache[pid] = (hari_ini(), item)
            except Exception:                                      # noqa: BLE001
                item = None
        if item is None:
            return None        # prediksi tersimpan sudah basi dan tidak bisa disegarkan -> pakai model statistik
    return {"meta": (h["model"], h["mae"]), "item": item}
