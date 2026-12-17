-- ============================================================
--  Chat AI (Text-to-SQL): view aman + peran database hanya-baca
--  Aman dijalankan berulang kali.
--
--  Cara kerja pemisahan data antar perusahaan:
--  - AI hanya boleh membaca view v_* di bawah ini (bukan tabel asli).
--  - Setiap view otomatis memfilter perusahaan_id memakai
--    current_setting('app.perusahaan_id'), yang diisi SERVER (bukan AI)
--    untuk setiap pertanyaan. Bila belum diisi, view memberi galat (aman).
--  - Peran nlq_reader hanya punya hak SELECT pada view ini.
--
--  Untuk database yang SUDAH berjalan (init hanya otomatis di volume baru):
--  PowerShell:
--    Get-Content db/init/09_nlq.sql | docker compose exec -T db psql -U stock -d stock_opname
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nlq_reader') THEN
    CREATE ROLE nlq_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  EXECUTE format('GRANT nlq_reader TO %I', current_user);
END $$;

CREATE OR REPLACE VIEW v_barang AS
SELECT b.kode,
       b.nama,
       COALESCE(k.nama, 'Lainnya') AS kategori,
       COALESCE(b.lokasi, '')      AS lokasi,
       b.satuan,
       b.stok,
       b.stok_minimum,
       b.harga,
       COALESCE(b.pemasok, '')     AS pemasok,
       b.kedaluwarsa,
       (b.stok < b.stok_minimum)   AS perlu_restock
FROM barang b
LEFT JOIN kategori k ON k.id = b.kategori_id
WHERE b.aktif
  AND b.perusahaan_id = current_setting('app.perusahaan_id')::bigint;

CREATE OR REPLACE VIEW v_transaksi AS
SELECT t.waktu,
       (t.waktu AT TIME ZONE 'Asia/Jakarta')::date AS tanggal,
       t.jenis,
       b.kode  AS barang_kode,
       b.nama  AS barang_nama,
       COALESCE(k.nama, 'Lainnya') AS kategori,
       t.jumlah,
       t.perubahan,
       t.stok_sebelum,
       t.stok_sesudah,
       COALESCE(t.catatan, '') AS catatan,
       t.sumber
FROM transaksi t
JOIN barang b ON b.id = t.barang_id
LEFT JOIN kategori k ON k.id = b.kategori_id
WHERE t.perusahaan_id = current_setting('app.perusahaan_id')::bigint;

CREATE OR REPLACE VIEW v_penjualan_harian AS
SELECT ph.tanggal,
       b.kode AS barang_kode,
       b.nama AS barang_nama,
       COALESCE(k.nama, 'Lainnya') AS kategori,
       ph.terjual
FROM penjualan_harian ph
JOIN barang b ON b.id = ph.barang_id
LEFT JOIN kategori k ON k.id = b.kategori_id
WHERE ph.perusahaan_id = current_setting('app.perusahaan_id')::bigint;

CREATE OR REPLACE VIEW v_opname AS
SELECT s.id AS sesi_id,
       s.status,
       s.dimulai_pada,
       s.diterapkan_pada,
       b.kode AS barang_kode,
       b.nama AS barang_nama,
       i.stok_sistem,
       i.stok_fisik,
       i.selisih
FROM opname_sesi s
JOIN opname_item i ON i.opname_sesi_id = s.id
JOIN barang b ON b.id = i.barang_id
WHERE s.perusahaan_id = current_setting('app.perusahaan_id')::bigint;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM nlq_reader;
GRANT USAGE ON SCHEMA public TO nlq_reader;
GRANT SELECT ON v_barang, v_transaksi, v_penjualan_harian, v_opname TO nlq_reader;
