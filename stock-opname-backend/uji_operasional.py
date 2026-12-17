"""Uji kalender operasional toko & dampaknya pada prediksi (tanpa database):
    python uji_operasional.py
"""
from datetime import date, timedelta

from app.analisis import HORIZON, MAX_HARI, analisis, hari_ini
from app.operasional import KalenderToko, kelompokkan_jadwal
from app.ramalan import ramal
from app.schemas import BarangOut

# 1. Uji aturan KalenderToko & pengelompokan rentang jadwal
minggu = date(2026, 12, 6)   # weekday() == 6 (Minggu)
senin = date(2026, 12, 7)    # weekday() == 0 (Senin)
selasa = date(2026, 12, 8)
rabu = date(2026, 12, 9)

kal = KalenderToko(
    hari_tutup={6},
    khusus={
        minggu: (True, "Buka khusus akhir tahun"),
        senin: (False, "Libur inventaris"),
        selasa: (False, "Libur inventaris"),
        rabu: (False, "Cuti bersama"),
    },
)
assert kal.buka_pada(minggu) is True
assert kal.buka_pada(senin) is False
assert kal.buka_pada(date(2026, 12, 13)) is False   # Minggu rutin lain
assert kal.buka_pada(date(2026, 12, 10)) is True

grup = kelompokkan_jadwal(kal.khusus)
assert len(grup) == 3
assert grup[1]["mulai"] == "2026-12-07" and grup[1]["selesai"] == "2026-12-08" and grup[1]["jumlahHari"] == 2

# 2. Uji 5 hari terakhir toko tutup: rata & tren tidak boleh jatuh palsu
akhir = hari_ini()
sales = [10.0] * 25 + [0.0] * 5
buka_hist = [True] * 25 + [False] * 5
net = [-10.0] * 25 + [0.0] * 5

b = BarangOut(
    id="1", nama="Beras", kode="123", kategori="Makanan", lokasi="A1",
    satuan="kg", stok=80.0, stokMin=20.0, harga=14000, emoji="🍚",
    gambar=None, pemasok="", kedaluwarsa=None, jumlahPesanUlang=None,
)

out_tutup = analisis(b, sales, net, 14, detail=True, buka_hist=buka_hist, buka_depan=[True] * HORIZON)
assert out_tutup.rata >= 9.0, f"rata harus tetap ~10/hari buka, bukan {out_tutup.rata}"
assert abs(out_tutup.trenPersen) <= 10, f"tren tidak boleh jatuh palsu, dapat {out_tutup.trenPersen}%"

# 3. Uji jadwal tutup di masa depan: prediksi hari tutup = 0, stok tidak turun, hariHabis lebih panjang
buka_depan_libur = [(k % 7) not in (5, 6) for k in range(HORIZON)]
ram_buka = ramal(sales, akhir, HORIZON, buka_hist=buka_hist, buka_depan=[True] * HORIZON)
ram_libur = ramal(sales, akhir, HORIZON, buka_hist=buka_hist, buka_depan=buka_depan_libur)
for k, on in enumerate(buka_depan_libur):
    if not on:
        assert ram_libur.fc[k] == 0.0, f"Hari tutup indeks {k} harus 0.0, dapat {ram_libur.fc[k]}"
    else:
        assert ram_libur.fc[k] > 0.0

out_libur = analisis(b, sales, net, 14, detail=True, buka_hist=buka_hist, buka_depan=buka_depan_libur)
assert out_libur.prediksi is not None
for k in range(1, len(out_libur.prediksi)):
    if not buka_depan_libur[k]:
        assert out_libur.prediksi[k].mid == out_libur.prediksi[k - 1].mid, "Stok tidak boleh turun di hari tutup"

assert out_libur.hariHabis is not None and out_tutup.hariHabis is not None
assert out_libur.hariHabis > out_tutup.hariHabis, (
    f"hariHabis saat ada jadwal tutup ({out_libur.hariHabis}) harus > selalu buka ({out_tutup.hariHabis})"
)

print("UJI_OPERASIONAL: OK")
