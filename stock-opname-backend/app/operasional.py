"""Status operasional & jadwal buka/tutup toko per perusahaan."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import text
from sqlalchemy.orm import Session

from .database import SessionLocal

ZONA = ZoneInfo("Asia/Jakarta")
NAMA_HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


def hari_ini() -> date:
    return datetime.now(ZONA).date()


def pastikan_skema() -> None:
    """Memastikan kolom & tabel operasional toko tersedia di database yang sudah berjalan."""
    with SessionLocal() as db:
        db.execute(
            text("ALTER TABLE perusahaan ADD COLUMN IF NOT EXISTS hari_tutup SMALLINT[] NOT NULL DEFAULT '{}'")
        )
        db.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS toko_jadwal_khusus (
                  perusahaan_id  BIGINT NOT NULL REFERENCES perusahaan(id) ON DELETE CASCADE,
                  tanggal        DATE NOT NULL,
                  buka           BOOLEAN NOT NULL DEFAULT FALSE,
                  catatan        TEXT NOT NULL DEFAULT '',
                  diubah_pada    TIMESTAMPTZ NOT NULL DEFAULT now(),
                  PRIMARY KEY (perusahaan_id, tanggal)
                )
                """
            )
        )
        db.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_toko_jadwal_perusahaan_tgl "
                "ON toko_jadwal_khusus (perusahaan_id, tanggal)"
            )
        )
        db.commit()


@dataclass
class KalenderToko:
    hari_tutup: set[int]
    khusus: dict[date, tuple[bool, str]]

    def buka_pada(self, tgl: date) -> bool:
        if tgl in self.khusus:
            return self.khusus[tgl][0]
        return tgl.weekday() not in self.hari_tutup

    def info_hari(self, tgl: date) -> tuple[bool, str]:
        if tgl in self.khusus:
            b, cat = self.khusus[tgl]
            if b:
                return True, cat or "Buka khusus hari ini"
            return False, cat or "Tutup sementara"
        if tgl.weekday() in self.hari_tutup:
            return False, f"Libur rutin hari {NAMA_HARI[tgl.weekday()]}"
        return True, "Operasional normal"

    def deret_buka(self, akhir: date, hari_mundur: int = 30, hari_maju: int = 60) -> tuple[list[bool], list[bool]]:
        buka_hist = [self.buka_pada(akhir - timedelta(days=hari_mundur - 1 - i)) for i in range(hari_mundur)]
        buka_depan = [self.buka_pada(akhir + timedelta(days=k)) for k in range(1, hari_maju + 1)]
        return buka_hist, buka_depan


def kelompokkan_jadwal(khusus: dict[date, tuple[bool, str]]) -> list[dict]:
    """Menggabungkan tanggal khusus berurutan dengan status & catatan sama menjadi rentang."""
    if not khusus:
        return []
    urut = sorted(khusus.items(), key=lambda item: item[0])
    hasil: list[dict] = []
    mulai, (buka_awal, cat_awal) = urut[0]
    selesai = mulai

    for tgl, (buka, cat) in urut[1:]:
        if tgl == selesai + timedelta(days=1) and buka == buka_awal and cat == cat_awal:
            selesai = tgl
        else:
            hasil.append(
                {
                    "mulai": mulai.isoformat(),
                    "selesai": selesai.isoformat(),
                    "jumlahHari": (selesai - mulai).days + 1,
                    "buka": buka_awal,
                    "catatan": cat_awal,
                }
            )
            mulai, selesai = tgl, tgl
            buka_awal, cat_awal = buka, cat

    hasil.append(
        {
            "mulai": mulai.isoformat(),
            "selesai": selesai.isoformat(),
            "jumlahHari": (selesai - mulai).days + 1,
            "buka": buka_awal,
            "catatan": cat_awal,
        }
    )
    return hasil


def muat_kalender(
    db: Session,
    pid: int,
    awal: date | None = None,
    akhir: date | None = None,
) -> KalenderToko:
    if awal is None:
        awal = hari_ini() - timedelta(days=60)
    if akhir is None:
        akhir = hari_ini() + timedelta(days=365)

    raw_hari = db.execute(
        text("SELECT COALESCE(hari_tutup, '{}') FROM perusahaan WHERE id = :p"),
        {"p": pid},
    ).scalar() or []

    rows = db.execute(
        text(
            """
            SELECT tanggal, buka, COALESCE(catatan, '')
            FROM toko_jadwal_khusus
            WHERE perusahaan_id = :p AND tanggal BETWEEN :a AND :b
            ORDER BY tanggal
            """
        ),
        {"p": pid, "a": awal, "b": akhir},
    ).all()

    return KalenderToko(
        hari_tutup={int(x) for x in raw_hari if 0 <= int(x) <= 6},
        khusus={tgl: (bool(bk), str(cat)) for tgl, bk, cat in rows},
    )
