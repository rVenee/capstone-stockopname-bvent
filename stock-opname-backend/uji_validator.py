"""Uji validator SQL (tanpa database): python uji_validator.py"""
from app.nlq.validator import SqlDitolak, validasi

BOLEH = [
    "SELECT nama, stok FROM v_barang WHERE stok < stok_minimum",
    "select nama from v_barang order by stok desc limit 5",
    "SELECT barang_nama, SUM(terjual) AS t FROM v_penjualan_harian WHERE tanggal >= date_trunc('month', now()) GROUP BY barang_nama ORDER BY t DESC LIMIT 5",
    "WITH x AS (SELECT * FROM v_barang) SELECT count(*) FROM x",
    "SELECT nama FROM v_barang UNION SELECT barang_nama FROM v_transaksi",
    "SELECT kategori, COUNT(*) FROM v_barang GROUP BY kategori",
    "SELECT nama FROM v_barang WHERE nama ILIKE '%beras%'",
    "SELECT nama FROM v_barang WHERE kedaluwarsa <= CURRENT_DATE + INTERVAL '30 days'",
]
DITOLAK = [
    "DELETE FROM barang", "DROP TABLE barang", "UPDATE barang SET stok = 0",
    "INSERT INTO barang (nama) VALUES ('x')", "TRUNCATE barang", "ALTER TABLE barang ADD COLUMN x int",
    "SELECT 1; DROP TABLE barang", "SELECT * FROM barang", "SELECT * FROM pengguna",
    "SELECT * FROM pg_catalog.pg_user", "SELECT * FROM public.barang", "SELECT pg_sleep(10)",
    "SELECT current_setting('app.perusahaan_id')", "SELECT set_config('app.perusahaan_id','1',false)",
    "WITH a AS (DELETE FROM barang RETURNING *) SELECT * FROM a",
    "SELECT * INTO hasil FROM v_barang", "SELECT * FROM v_barang FOR UPDATE",
    "SELECT * FROM generate_series(1,100000000)", "COPY barang TO '/tmp/x'", "SET ROLE postgres",
    "SELECT pg_read_file('/etc/passwd')", "", "ini bukan sql",
    "SELECT * FROM information_schema.tables", "SELECT * FROM pengguna_view",
]

gagal = 0
for s in BOLEH:
    try:
        validasi(s)
    except SqlDitolak as e:
        gagal += 1; print("SEHARUSNYA BOLEH:", s, "->", e)
for s in DITOLAK:
    try:
        validasi(s)
        gagal += 1; print("SEHARUSNYA DITOLAK:", repr(s))
    except SqlDitolak:
        pass
# batas baris
assert "LIMIT 200" in validasi("SELECT * FROM v_barang").upper().replace("\n", " ")
assert "LIMIT 5" in validasi("SELECT * FROM v_barang LIMIT 5").upper().replace("\n", " ")
assert "LIMIT 200" in validasi("SELECT * FROM v_barang LIMIT 99999").upper().replace("\n", " ")
print(f"Validator: {len(BOLEH)} boleh, {len(DITOLAK)} ditolak, gagal={gagal}")
raise SystemExit(1 if gagal else 0)
