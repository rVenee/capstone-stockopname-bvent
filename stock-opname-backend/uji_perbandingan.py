r"""Benchmark perbandingan akurasi & waktu proses: Model Statistik Bawaan vs AutoGluon.

Menguji kedua mesin prediksi secara adil (apple-to-apple) pada potongan data yang sama persis
dari retail_store_inventory.csv (Store S001, 20 produk x 90 hari terakhir):
  - Data latih : 83 hari pertama per produk
  - Data uji   : 7 hari terakhir per produk (HOLDOUT = 7, total 140 titik uji harian)

Cara menjalankan (di folder stock-opname-backend, tanpa perlu Docker menyala):
    .\.venv\Scripts\python.exe uji_perbandingan.py
"""
from __future__ import annotations

import argparse
import math
import shutil
import time
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from app.ramalan import _ma7, ramal
from katalog_retail import info_produk

CSV_BAWAAN = Path(r"c:\Users\USER\Downloads\retail_store_inventory.csv")
LAPORAN_MD = Path("data_demo/hasil_perbandingan_model.md")
FOLDER_BENCH = Path("models/_bench_tmp")


def _metrik(pred_map: dict[str, list[float]], nyata_map: dict[str, list[float]]) -> tuple[float, float, float]:
    selisih_abs: list[float] = []
    selisih_kuadrat: list[float] = []
    total_nyata = 0.0
    for pid, nyata in nyata_map.items():
        pred = pred_map[pid]
        for p, a in zip(pred, nyata):
            err = abs(p - a)
            selisih_abs.append(err)
            selisih_kuadrat.append((p - a) ** 2)
            total_nyata += abs(a)
    mae = sum(selisih_abs) / len(selisih_abs)
    rmse = math.sqrt(sum(selisih_kuadrat) / len(selisih_kuadrat))
    wape = (sum(selisih_abs) / total_nyata * 100.0) if total_nyata > 0 else 0.0
    return mae, rmse, wape


def jalankan_benchmark(jalur_csv: Path, toko: str = "S001", n_hari: int = 90, holdout: int = 7) -> None:
    if not jalur_csv.exists():
        raise FileNotFoundError(f"Berkas CSV tidak ditemukan: {jalur_csv}")

    df = pd.read_csv(jalur_csv)
    df = df[df["Store ID"] == toko].copy()
    df["Date"] = pd.to_datetime(df["Date"]).dt.date
    tgl_unik = sorted(df["Date"].unique())[-n_hari:]
    df = df[df["Date"].isin(tgl_unik)].sort_values(["Product ID", "Date"])

    n_latih = n_hari - holdout
    tgl_acuan = date(2026, 12, 17)
    tgl_deret = [tgl_acuan - timedelta(days=n_hari - 1 - i) for i in range(n_hari)]
    tgl_cutoff = tgl_deret[n_latih - 1]

    produk_ids = sorted(df["Product ID"].unique())
    seri_latih: dict[str, list[float]] = {}
    nyata_uji: dict[str, list[float]] = {}
    nama_produk: dict[str, str] = {}

    for pid in produk_ids:
        sub = df[df["Product ID"] == pid].sort_values("Date")
        meta = info_produk(pid, str(sub.iloc[-1]["Category"]), float(sub.iloc[-1]["Price"]))
        nama_produk[pid] = meta["nama"]
        peta = {r["Date"]: float(r["Units Sold"]) for _, r in sub.iterrows()}
        penuh = [max(0.0, peta.get(t, 0.0)) for t in tgl_unik]
        seri_latih[pid] = penuh[:n_latih]
        nyata_uji[pid] = penuh[n_latih:]

    # 1. Baseline Rata-rata 7 Hari
    t0 = time.perf_counter()
    pred_ma7 = {pid: _ma7(seri_latih[pid][-30:], holdout, tgl_cutoff) for pid in produk_ids}
    waktu_ma7 = time.perf_counter() - t0

    # 2. Model Statistik Bawaan (ramalan.py, jendela 30 hari sesuai aplikasi)
    t0 = time.perf_counter()
    pred_stat: dict[str, list[float]] = {}
    model_stat: dict[str, str] = {}
    for pid in produk_ids:
        r = ramal(seri_latih[pid][-30:], tgl_cutoff, horizon=holdout)
        pred_stat[pid] = r.fc[:holdout]
        model_stat[pid] = r.nama
    waktu_stat = time.perf_counter() - t0

    # 3. AutoGluon TimeSeriesPredictor (83 hari latih -> prediksi 14 hari, ambil 7 hari pertama)
    from autogluon.timeseries import TimeSeriesDataFrame, TimeSeriesPredictor

    baris_ts = []
    for pid in produk_ids:
        for t, val in zip(tgl_deret[:n_latih], seri_latih[pid]):
            baris_ts.append({"item_id": pid, "timestamp": pd.Timestamp(t), "target": float(val)})
    ts_latih = TimeSeriesDataFrame.from_data_frame(
        pd.DataFrame(baris_ts), id_column="item_id", timestamp_column="timestamp"
    )

    shutil.rmtree(FOLDER_BENCH, ignore_errors=True)
    t0 = time.perf_counter()
    try:
        predictor = TimeSeriesPredictor(
            prediction_length=14,
            target="target",
            eval_metric="MAE",
            quantile_levels=[0.1, 0.5, 0.9],
            freq="D",
            path=str(FOLDER_BENCH),
            verbosity=0,
            log_to_file=False,
        ).fit(ts_latih, presets="fast_training", time_limit=300)
        waktu_ag_latih = time.perf_counter() - t0

        t1 = time.perf_counter()
        hasil_ag = predictor.predict(ts_latih)
        waktu_ag_pred = time.perf_counter() - t1
        model_terbaik = predictor.model_best

        pred_ag_med: dict[str, list[float]] = {}
        pred_ag_mean: dict[str, list[float]] = {}
        for pid in produk_ids:
            p = hasil_ag.loc[pid]
            pred_ag_med[pid] = [max(0.0, float(v)) for v in p["0.5"].to_numpy()[:holdout]]
            pred_ag_mean[pid] = [max(0.0, float(v)) for v in p["mean"].to_numpy()[:holdout]]
    finally:
        shutil.rmtree(FOLDER_BENCH, ignore_errors=True)

    mae_ma7, rmse_ma7, wape_ma7 = _metrik(pred_ma7, nyata_uji)
    mae_stat, rmse_stat, wape_stat = _metrik(pred_stat, nyata_uji)
    mae_ag_med, rmse_ag_med, wape_ag_med = _metrik(pred_ag_med, nyata_uji)
    mae_ag_mean, rmse_ag_mean, wape_ag_mean = _metrik(pred_ag_mean, nyata_uji)

    # Pilih kolom prediksi AutoGluon yang dipakai produksi (mean pada _prediksi, 0.5 pada skor MAE)
    menang_ag = 0
    baris_produk = []
    for pid in produk_ids:
        err_s = sum(abs(a - b) for a, b in zip(pred_stat[pid], nyata_uji[pid])) / holdout
        err_a = sum(abs(a - b) for a, b in zip(pred_ag_med[pid], nyata_uji[pid])) / holdout
        if err_a <= err_s:
            menang_ag += 1
        baris_produk.append((pid, nama_produk[pid], model_stat[pid], err_s, err_a))

    print("\n=== HASIL BENCHMARK PERBANDINGAN MODEL (STORE S001, 20 PRODUK, HOLDOUT 7 HARI) ===")
    print(f"Data Latih : {n_latih} hari per produk ({n_latih * len(produk_ids):,} observasi)")
    print(f"Data Uji   : {holdout} hari terakhir per produk ({holdout * len(produk_ids)} titik uji)")
    print(f"AutoGluon  : model terbaik = {model_terbaik}")
    print("-" * 86)
    print(f"{'Mesin Prediksi':<34} | {'MAE (unit/hr)':>13} | {'RMSE':>10} | {'WAPE (%)':>9} | {'Waktu':>10}")
    print("-" * 86)
    print(f"{'1. Baseline Rata-rata 7 Hari':<34} | {mae_ma7:>13.2f} | {rmse_ma7:>10.2f} | {wape_ma7:>8.2f}% | {waktu_ma7 * 1000:>7.2f} ms")
    print(f"{'2. Statistik Bawaan (ramalan.py)':<34} | {mae_stat:>13.2f} | {rmse_stat:>10.2f} | {wape_stat:>8.2f}% | {waktu_stat * 1000:>7.2f} ms")
    print(f"{'3. AutoGluon (median q0.5)':<34} | {mae_ag_med:>13.2f} | {rmse_ag_med:>10.2f} | {wape_ag_med:>8.2f}% | {waktu_ag_latih:>6.1f}s + {waktu_ag_pred * 1000:.0f}ms")
    print(f"{'4. AutoGluon (mean produksi)':<34} | {mae_ag_mean:>13.2f} | {rmse_ag_mean:>10.2f} | {wape_ag_mean:>8.2f}% | (idem)")
    print("-" * 86)
    print(f"Produk dengan MAE AutoGluon <= Statistik: {menang_ag} dari {len(produk_ids)} produk.\n")

    LAPORAN_MD.parent.mkdir(parents=True, exist_ok=True)
    md = [
        "# Hasil Benchmark Perbandingan Model Prediksi B Vent",
        "",
        f"- **Dataset:** `retail_store_inventory.csv` (`Store ID = {toko}`, `{len(produk_ids)}` produk, `{n_hari}` hari terakhir)",
        f"- **Skema Evaluasi:** Holdout Backtest `{n_latih}` hari data latih vs `{holdout}` hari terakhir data uji (`{holdout * len(produk_ids)}` titik uji)",
        f"- **Model Terbaik AutoGluon:** `{model_terbaik}`",
        "",
        "## 1. Tabel Ringkasan Utama (Siap Masuk Slide Presentasi)",
        "",
        "| Mesin Prediksi | MAE (unit/hari) | RMSE | WAPE (%) | Waktu Proses |",
        "|---|---:|---:|---:|---:|",
        f"| Baseline Rata-rata 7 Hari | `{mae_ma7:.2f}` | `{rmse_ma7:.2f}` | `{wape_ma7:.2f}%` | `{waktu_ma7 * 1000:.2f} ms` |",
        f"| **Statistik Bawaan (`ramalan.py`)** | **`{mae_stat:.2f}`** | **`{rmse_stat:.2f}`** | **`{wape_stat:.2f}%`** | **`{waktu_stat * 1000:.2f} ms`** |",
        f"| **AutoGluon (`{model_terbaik}`, q0.5)** | **`{mae_ag_med:.2f}`** | **`{rmse_ag_med:.2f}`** | **`{wape_ag_med:.2f}%`** | **`{waktu_ag_latih:.1f} dtk latih / {waktu_ag_pred * 1000:.0f} ms prediksi`** |",
        f"| AutoGluon (`{model_terbaik}`, mean) | `{mae_ag_mean:.2f}` | `{rmse_ag_mean:.2f}` | `{wape_ag_mean:.2f}%` | `{waktu_ag_latih:.1f} dtk latih / {waktu_ag_pred * 1000:.0f} ms prediksi` |",
        "",
        f"- **Keunggulan per Produk:** AutoGluon unggul atau setara pada **`{menang_ag}` dari `{len(produk_ids)}` produk**.",
        "",
        "## 2. Rincian MAE 7 Hari Uji per Produk",
        "",
        "| ID Asal | Nama Produk di B Vent | Metode Statistik Terpilih | MAE Statistik | MAE AutoGluon | Lebih Akurat |",
        "|---|---|---|---:|---:|---|",
    ]
    for pid, nama, m_nama, err_s, err_a in baris_produk:
        unggul = "AutoGluon" if err_a <= err_s else "Statistik"
        md.append(f"| `{pid}` | {nama} | {m_nama} | `{err_s:.2f}` | `{err_a:.2f}` | **{unggul}** |")

    LAPORAN_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"[laporan] Tabel Markdown tersimpan di: {LAPORAN_MD}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark Statistik Bawaan vs AutoGluon pada S001.")
    parser.add_argument("--csv", type=Path, default=CSV_BAWAAN)
    parser.add_argument("--toko", default="S001")
    parser.add_argument("--hari", type=int, default=90)
    parser.add_argument("--holdout", type=int, default=7)
    args = parser.parse_args()
    jalankan_benchmark(args.csv, args.toko, args.hari, args.holdout)


if __name__ == "__main__":
    main()
