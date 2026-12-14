"""Uji model prediksi tanpa database: python uji_analisis.py
Membuat 700 barang sintetis (pola mingguan + tren + derau), lalu mengukur:
  - waktu rekomendasi (target <= 15 detik)
  - galat (MAE) 7 hari ke depan dibanding baseline rata-rata 7 hari
"""
import random
import time
from datetime import timedelta

from app.analisis import MAX_HARI, hari_ini, rekomendasi
from app.ramalan import _ma7, ramal
from app.schemas import BarangOut

random.seed(7)
N = 700
akhir = hari_ini()
barang, penjualan = [], {}
uji = []   # (seri penuh 37 hari)
for i in range(N):
    dasar = random.choice([0.5, 2, 5, 12, 30])
    tren = random.choice([0, 0, 0.02, -0.02, 0.05])
    kuat = random.choice([0.0, 0.3, 0.6])
    derau = random.choice([0.2, 0.4])
    seri = []
    for t in range(MAX_HARI + 7):
        tgl = akhir - timedelta(days=MAX_HARI + 6 - t)
        mus = 1 + kuat * (1 if tgl.weekday() >= 5 else -0.3)
        mu = max(0.0, dasar * (1 + tren * t / 3) * mus)
        seri.append(max(0.0, round(random.gauss(mu, derau * mu + 0.01), 1)))
    uji.append(seri)
    penjualan[i + 1] = seri[:MAX_HARI]      # 30 hari yang dilihat model
    stok = round(dasar * random.choice([3, 8, 15, 25]), 1)
    barang.append(BarangOut(
        id=str(i + 1), nama=f"Barang {i + 1}", kode=str(i), kategori="Uji", lokasi="R1",
        satuan="pcs", stok=stok, stokMin=round(dasar * 4, 1), harga=1000, emoji="📦",
        gambar=None, pemasok="", kedaluwarsa=None, jumlahPesanUlang=None))

t0 = time.time()
saran = rekomendasi(barang, penjualan, {i: [0.0] * MAX_HARI for i in range(1, N + 1)}, 30)
dt = time.time() - t0
print(f"Rekomendasi {N} barang: {len(saran)} saran dalam {dt:.2f} detik (target <= 15 detik)")
assert dt <= 15

# akurasi 7 hari ke depan (data 30 hari -> ramal 7 hari berikutnya)
e_baru = e_dasar = tot = 0.0
dipilih = {}
for seri in uji:
    hist, depan = seri[:MAX_HARI], seri[MAX_HARI:]
    r = ramal(hist, akhir, 7)
    dipilih[r.nama] = dipilih.get(r.nama, 0) + 1
    base = _ma7(hist, 7, akhir)
    e_baru += sum(abs(a - b) for a, b in zip(r.fc, depan))
    e_dasar += sum(abs(a - b) for a, b in zip(base, depan))
    tot += sum(depan)
print(f"WAPE model   : {e_baru / tot:.1%}")
print(f"WAPE baseline: {e_dasar / tot:.1%}  (rata-rata 7 hari)")
print("Model terpilih:", dipilih)
assert e_baru <= e_dasar * 1.02, "model baru tidak boleh lebih buruk dari baseline"
print("OK")
