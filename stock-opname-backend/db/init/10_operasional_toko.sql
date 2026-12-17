-- ============================================================
--  Status operasional & jadwal buka/tutup toko per perusahaan
--  Aman dijalankan berulang kali.
--  PowerShell (untuk DB yang sudah berjalan):
--    Get-Content db/init/10_operasional_toko.sql | docker compose exec -T db psql -U stock -d stock_opname
-- ============================================================

ALTER TABLE perusahaan
  ADD COLUMN IF NOT EXISTS hari_tutup SMALLINT[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS toko_jadwal_khusus (
  perusahaan_id  BIGINT NOT NULL REFERENCES perusahaan(id) ON DELETE CASCADE,
  tanggal        DATE NOT NULL,
  buka           BOOLEAN NOT NULL DEFAULT FALSE,
  catatan        TEXT NOT NULL DEFAULT '',
  diubah_pada    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (perusahaan_id, tanggal)
);

CREATE INDEX IF NOT EXISTS idx_toko_jadwal_perusahaan_tgl
  ON toko_jadwal_khusus (perusahaan_id, tanggal);
