# Hasil Benchmark Perbandingan Model Prediksi B Vent

- **Dataset:** `retail_store_inventory.csv` (`Store ID = S001`, `20` produk, `90` hari terakhir)
- **Skema Evaluasi:** Holdout Backtest `83` hari data latih vs `7` hari terakhir data uji (`140` titik uji)
- **Model Terbaik AutoGluon:** `WeightedEnsemble`

## 1. Tabel Ringkasan Utama (Siap Masuk Slide Presentasi)

| Mesin Prediksi | MAE (unit/hari) | RMSE | WAPE (%) | Waktu Proses |
|---|---:|---:|---:|---:|
| Baseline Rata-rata 7 Hari | `85.46` | `102.43` | `68.58%` | `0.02 ms` |
| **Statistik Bawaan (`ramalan.py`)** | **`82.88`** | **`100.97`** | **`66.51%`** | **`3.48 ms`** |
| **AutoGluon (`WeightedEnsemble`, q0.5)** | **`75.64`** | **`93.00`** | **`60.70%`** | **`49.6 dtk latih / 1552 ms prediksi`** |
| AutoGluon (`WeightedEnsemble`, mean) | `75.64` | `93.00` | `60.70%` | `49.6 dtk latih / 1552 ms prediksi` |

- **Keunggulan per Produk:** AutoGluon unggul atau setara pada **`13` dari `20` produk**.

## 2. Rincian MAE 7 Hari Uji per Produk

| ID Asal | Nama Produk di B Vent | Metode Statistik Terpilih | MAE Statistik | MAE AutoGluon | Lebih Akurat |
|---|---|---|---:|---:|---|
| `P0001` | Balok Susun Edukasi 120 Pcs | Rata-rata 7 hari | `105.47` | `79.95` | **AutoGluon** |
| `P0002` | Rak Serbaguna 3 Susun | Rata-rata 7 hari | `85.00` | `61.10` | **AutoGluon** |
| `P0003` | Puzzle Kayu Alfabet | Rata-rata 7 hari | `76.29` | `75.64` | **AutoGluon** |
| `P0004` | Beras Premium 5kg | Rata-rata 7 hari | `95.27` | `84.54` | **AutoGluon** |
| `P0005` | Minyak Goreng Sawit 2L | Rata-rata 7 hari | `120.02` | `116.38` | **AutoGluon** |
| `P0006` | Mouse Wireless Optik | Pola mingguan | `47.74` | `48.71` | **Statistik** |
| `P0007` | Kaos Katun Polos Lengan Pendek | Exponential smoothing (lambat) | `99.84` | `100.01` | **Statistik** |
| `P0008` | Kabel Data USB-C Fast Charge | Rata-rata 7 hari | `73.69` | `74.28` | **Statistik** |
| `P0009` | Earphone In-Ear Stereo | Pola mingguan | `49.38` | `53.69` | **Statistik** |
| `P0010` | Lampu Meja Belajar Lipat | Pola mingguan | `112.65` | `73.30` | **AutoGluon** |
| `P0011` | Power Bank 10000mAh | Rata-rata 7 hari | `89.67` | `90.52` | **Statistik** |
| `P0012` | Lampu Bohlam LED 12W | Pola mingguan | `99.36` | `101.70` | **Statistik** |
| `P0013` | Susu UHT Full Cream 1L | Rata-rata 7 hari | `56.82` | `56.46` | **AutoGluon** |
| `P0014` | Gula Pasir Kristal 1kg | Rata-rata 7 hari | `89.33` | `88.51` | **AutoGluon** |
| `P0015` | Adaptor Charger Dual Port | Rata-rata 7 hari | `70.84` | `69.80` | **AutoGluon** |
| `P0016` | Stopkontak Kabel 4 Lubang | Rata-rata 7 hari | `125.45` | `76.49` | **AutoGluon** |
| `P0017` | Mobil Remot Kontrol Mini | Rata-rata 7 hari | `67.84` | `63.29` | **AutoGluon** |
| `P0018` | Flashdisk USB 64GB | Rata-rata 7 hari | `50.71` | `70.60` | **Statistik** |
| `P0019` | Kemeja Kerja Lengan Panjang | Rata-rata 7 hari | `47.51` | `42.07` | **AutoGluon** |
| `P0020` | Baterai Alkaline AA Isi 4 | Rata-rata 7 hari | `94.67` | `85.73` | **AutoGluon** |
