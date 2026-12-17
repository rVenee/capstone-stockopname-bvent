"""Prompt untuk model bahasa: deskripsi skema (RAG skema kecil) + contoh pertanyaan."""

SKEMA = """\
Database PostgreSQL stok gudang. Kamu HANYA boleh membaca 4 view berikut (tidak ada tabel lain):

v_barang(kode, nama, kategori, lokasi, satuan, stok, stok_minimum, harga, pemasok, kedaluwarsa, perlu_restock)
  -- satu baris per barang aktif. stok = jumlah sekarang. perlu_restock = TRUE bila stok < stok_minimum.
v_transaksi(waktu, tanggal, jenis, barang_kode, barang_nama, kategori, jumlah, perubahan, stok_sebelum, stok_sesudah, catatan, sumber)
  -- riwayat pergerakan. jenis: 'masuk' | 'keluar' | 'opname'. jumlah selalu positif. sumber: 'app' | 'impor'.
v_penjualan_harian(tanggal, barang_kode, barang_nama, kategori, terjual)
  -- total barang KELUAR per barang per hari. Pakai ini untuk pertanyaan "terjual / laku / penjualan".
v_opname(sesi_id, status, dimulai_pada, diterapkan_pada, barang_kode, barang_nama, stok_sistem, stok_fisik, selisih)
  -- hasil hitung fisik stock opname per barang. selisih = stok_fisik - stok_sistem.

ATURAN:
- Tulis SATU perintah SELECT PostgreSQL saja. Jangan INSERT/UPDATE/DELETE/DROP.
- Jangan memakai kolom perusahaan_id (data sudah otomatis dibatasi ke perusahaan pengguna).
- Pencarian nama barang pakai ILIKE '%kata%'.
- "bulan ini" = tanggal >= date_trunc('month', CURRENT_DATE). "minggu ini" = tanggal >= date_trunc('week', CURRENT_DATE). "hari ini" = tanggal = CURRENT_DATE.
- "7 hari terakhir" = tanggal >= CURRENT_DATE - 6.
- Beri alias kolom yang mudah dibaca (mis. AS terjual, AS total_stok).
- Untuk "paling/terbanyak/terlaris" gunakan ORDER BY ... DESC LIMIT 5 (atau sesuai angka yang diminta).
- Jika pertanyaan tidak bisa dijawab dari view di atas, balas persis: TIDAK_BISA
- Balas hanya dengan SQL, tanpa penjelasan.
"""

CONTOH = [
    ("Stok di bawah minimum?",
     "SELECT nama, stok, stok_minimum FROM v_barang WHERE stok < stok_minimum ORDER BY stok - stok_minimum;"),
    ("Barang paling laku bulan ini?",
     "SELECT barang_nama AS nama, SUM(terjual) AS terjual FROM v_penjualan_harian "
     "WHERE tanggal >= date_trunc('month', CURRENT_DATE) GROUP BY barang_nama ORDER BY terjual DESC LIMIT 5;"),
    ("Berapa stok beras?",
     "SELECT nama, stok, satuan, lokasi FROM v_barang WHERE nama ILIKE '%beras%';"),
    ("Ada berapa barang di kategori Minuman?",
     "SELECT COUNT(*) AS jumlah_barang FROM v_barang WHERE kategori ILIKE 'minuman';"),
    ("Barang apa saja yang ada di Rak A-1?",
     "SELECT nama, stok, satuan FROM v_barang WHERE lokasi ILIKE 'rak a-1';"),
    ("Total nilai stok seluruh barang?",
     "SELECT SUM(stok * harga) AS total_nilai_stok FROM v_barang;"),
    ("Barang masuk 7 hari terakhir?",
     "SELECT barang_nama AS nama, SUM(jumlah) AS total_masuk FROM v_transaksi "
     "WHERE jenis = 'masuk' AND tanggal >= CURRENT_DATE - 6 GROUP BY barang_nama ORDER BY total_masuk DESC;"),
    ("Barang yang kedaluwarsa dalam 30 hari?",
     "SELECT nama, kedaluwarsa, stok FROM v_barang WHERE kedaluwarsa IS NOT NULL "
     "AND kedaluwarsa <= CURRENT_DATE + 30 ORDER BY kedaluwarsa;"),
    ("Selisih opname terbesar?",
     "SELECT barang_nama AS nama, stok_sistem, stok_fisik, selisih FROM v_opname "
     "ORDER BY ABS(selisih) DESC LIMIT 5;"),
]


def pesan_awal(pertanyaan: str, galat: str | None = None, sql_lama: str | None = None) -> list[dict]:
    msgs = [{"role": "system", "content": SKEMA}]
    for q, s in CONTOH:
        msgs.append({"role": "user", "content": q})
        msgs.append({"role": "assistant", "content": s})
    msgs.append({"role": "user", "content": pertanyaan})
    if galat and sql_lama:
        msgs.append({"role": "assistant", "content": sql_lama})
        msgs.append({
            "role": "user",
            "content": f"SQL itu gagal: {galat}\nPerbaiki dan balas hanya dengan SQL yang benar untuk pertanyaan: {pertanyaan}",
        })
    return msgs
