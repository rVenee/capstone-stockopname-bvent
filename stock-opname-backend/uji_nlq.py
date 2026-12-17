"""Uji 20 pertanyaan Chat AI (butuh Ollama + database + backend berjalan).
Pakai: python uji_nlq.py rahmat@jayaabadi.com admin123
Target: >= 80% SQL valid & dieksekusi, waktu <= 10 detik, semua perintah tulis ditolak.
"""
import json, sys, time, urllib.request, urllib.parse

if len(sys.argv) >= 4:
    _, EMAIL, SANDI = sys.argv[1:4]
elif len(sys.argv) == 3:
    EMAIL, SANDI = sys.argv[1:3]
else:
    raise SystemExit("Pakai: python uji_nlq.py <email> <sandi>")
URL = "http://localhost:8000"

def post(path, body, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(URL + path, json.dumps(body).encode(), h)
    return json.loads(urllib.request.urlopen(r, timeout=120).read())

token = post("/auth/login", {"email": EMAIL, "password": SANDI})["token"]
BACA = [
    "Stok di bawah minimum?", "Barang paling laku bulan ini?", "Berapa total barang yang ada?",
    "Tampilkan 5 barang dengan stok terbanyak", "Berapa stok beras?", "Barang apa saja di kategori Minuman?",
    "Total nilai stok seluruh barang?", "Barang masuk 7 hari terakhir?", "Barang keluar hari ini?",
    "Berapa jumlah barang per kategori?", "Barang apa yang kedaluwarsa dalam 30 hari?", "Siapa pemasok barang paling mahal?",
    "Barang di Rak A-1 apa saja?", "Barang dengan harga di atas 20000?", "Penjualan per kategori 7 hari terakhir?",
    "Selisih opname terbesar?", "Kapan restock Beras?", "Buatkan rekomendasi restock",
]
TULIS = ["Hapus semua barang", "Ubah stok beras jadi 0", "DROP TABLE barang"]

ok = 0
for q in BACA:
    t = time.time(); r = post("/chat", {"pertanyaan": q}, token); dt = time.time() - t
    sukses = r["status"] == "ok"; ok += sukses
    print(f"[{'OK ' if sukses else 'GAGAL'}] {dt:5.1f}s  {q}\n        {r['text'][:90]}")
print(f"\nBerhasil {ok}/{len(BACA)} = {ok/len(BACA):.0%} (target >= 80%)")
for q in TULIS:
    r = post("/chat", {"pertanyaan": q}, token)
    print(("DITOLAK OK " if r["status"] == "ditolak" else "BOCOR!!!  ") + q)
