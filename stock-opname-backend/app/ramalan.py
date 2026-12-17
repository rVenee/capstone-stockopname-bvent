"""Model peramalan permintaan harian (tanpa dependensi tambahan, cepat untuk ratusan barang).

Untuk setiap barang dicoba beberapa model ringan, lalu dipilih yang paling akurat pada
pengujian mundur (rolling-origin backtest) 7 hari terakhir:

  1. Rata-rata 7 hari          (pembanding / baseline)
  2. Exponential smoothing     (alpha 0.3 dan 0.5)
  3. Holt teredam              (level + tren, tren meredup agar tidak melonjak)
  4. Musiman mingguan          (pola per hari dalam seminggu, dipangkas agar tidak berlebihan)

Model non-baseline hanya dipilih bila galatnya sedikit lebih kecil dari baseline
(prinsip: pilih yang sederhana kecuali model lain jelas lebih baik).
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, timedelta

MIN_DATA = 21      # data minimum (hari) agar model dipilih lewat pengujian
K_UJI = 7          # jumlah titik asal pada pengujian mundur
H_UJI = 3          # horizon yang dinilai pada pengujian (hari)
AMBANG = 0.97      # model lain harus lebih baik >= 3% dari baseline


def _rata(a) -> float:
    return sum(a) / len(a) if a else 0.0


def _ma7(y, h, akhir):
    return [_rata(y[-7:])] * h


def _level_ses(y, a):
    lvl = y[0]
    for v in y[1:]:
        lvl = a * v + (1 - a) * lvl
    return lvl


def _ses(a):
    return lambda y, h, akhir: [max(0.0, _level_ses(y, a))] * h


def _holt_teredam(y, h, akhir, a=0.3, b=0.1, phi=0.9):
    n = len(y)
    lvl = y[0]
    k = min(n - 1, 6)
    tr = (y[k] - y[0]) / k if k > 0 else 0.0
    for v in y[1:]:
        prev = lvl
        lvl = a * v + (1 - a) * (lvl + phi * tr)
        tr = b * (lvl - prev) + (1 - b) * phi * tr
    out, acc, ph = [], 0.0, 1.0
    for _ in range(h):
        ph *= phi
        acc += ph
        out.append(max(0.0, lvl + acc * tr))
    return out


def _musiman_tgl(
    y: list[float],
    tgl_hist: list[date],
    tgl_target: list[date],
    a: float = 0.3,
    ada_tutup: bool = False,
) -> list[float]:
    if not tgl_target:
        return []
    m = _rata(y)
    if m <= 0:
        return [0.0] * len(tgl_target)
    jml, cnt = [0.0] * 7, [0] * 7
    for d, v in zip(tgl_hist, y):
        w = d.weekday()
        jml[w] += v
        cnt[w] += 1
    fak = [1.0] * 7
    min_cnt = 2 if ada_tutup else 3
    for w in range(7):
        if cnt[w] >= min_cnt:
            fak[w] = 1 + 0.5 * ((jml[w] / cnt[w]) / m - 1)   # dipangkas separuh
    lvl = _level_ses([v / fak[d.weekday()] for d, v in zip(tgl_hist, y)], a)
    return [max(0.0, lvl * fak[d.weekday()]) for d in tgl_target]


def _musiman(y, h, akhir, a=0.3):
    n = len(y)
    tgl_hist = [akhir - timedelta(days=n - 1 - i) for i in range(n)]
    tgl_target = [akhir + timedelta(days=i) for i in range(1, h + 1)]
    return _musiman_tgl(y, tgl_hist, tgl_target, a=a, ada_tutup=False)


MODEL = [
    ("Rata-rata 7 hari", _ma7),
    ("Exponential smoothing (lambat)", _ses(0.3)),
    ("Exponential smoothing (cepat)", _ses(0.5)),
    ("Holt teredam (tren)", _holt_teredam),
    ("Pola mingguan", _musiman),
]


def _uji(fn, y, akhir, nama: str = "", tgl_hist: list[date] | None = None, ada_tutup: bool = False):
    """Galat rata-rata (MAE, horizon 1..H_UJI) dan RMSE langkah-1 dari pengujian mundur."""
    n = len(y)
    mutlak, kuadrat1 = [], []
    for t in range(max(14, n - K_UJI), n):
        if nama == "Pola mingguan" and tgl_hist is not None:
            fc = _musiman_tgl(y[:t], tgl_hist[:t], tgl_hist[t : t + H_UJI], ada_tutup=ada_tutup)
        else:
            fc = fn(y[:t], H_UJI, akhir - timedelta(days=n - t))
        for j in range(H_UJI):
            if t + j < n:
                mutlak.append(abs(fc[j] - y[t + j]))
        kuadrat1.append((fc[0] - y[t]) ** 2)
    if not mutlak:
        return float("inf"), 0.0
    return _rata(mutlak), math.sqrt(_rata(kuadrat1))


@dataclass
class Ramalan:
    nama: str
    fc: list[float]     # permintaan harian untuk hari ke-1.. (mulai besok)
    sigma: float        # simpangan galat prediksi 1 hari
    mae: float | None   # MAE pengujian mundur (None bila data kurang)
    mae_baseline: float | None


def ramal(
    y: list[float],
    akhir: date,
    horizon: int = 60,
    buka_hist: list[bool] | None = None,
    buka_depan: list[bool] | None = None,
) -> Ramalan:
    """y[-1] = data pada tanggal `akhir`. Mengembalikan ramalan `horizon` hari ke depan."""
    n_y = len(y)
    pasangan = []
    for i, v in enumerate(y):
        val = float(v)
        if buka_hist is None or buka_hist[i] or val > 0:
            pasangan.append((akhir - timedelta(days=n_y - 1 - i), val))

    y_aktif = [v for _, v in pasangan]
    tgl_aktif = [d for d, _ in pasangan]
    ada_tutup = buka_hist is not None and not all(buka_hist)

    if not y_aktif or sum(y_aktif) <= 0:
        return Ramalan("Tidak ada riwayat penjualan", [0.0] * horizon, 0.0, None, None)

    def _petakan_masa_depan(fc_aktif: list[float]) -> list[float]:
        if buka_depan is None:
            return fc_aktif[:horizon]
        out, idx = [], 0
        for k in range(horizon):
            if not buka_depan[k]:
                out.append(0.0)
            else:
                out.append(fc_aktif[idx] if idx < len(fc_aktif) else 0.0)
                idx += 1
        return out

    n_buka = sum(1 for on in buka_depan[:horizon] if on) if buka_depan is not None else horizon
    min_aktif = 16 if ada_tutup else MIN_DATA

    if len(y_aktif) < min_aktif:
        sd = math.sqrt(_rata([(v - _rata(y_aktif)) ** 2 for v in y_aktif]))
        fc = [0.0] * horizon if n_buka == 0 else _petakan_masa_depan(_ma7(y_aktif, n_buka, akhir))
        return Ramalan("Rata-rata 7 hari (data sedikit)", fc, sd, None, None)

    hasil = [(nama, fn, *_uji(fn, y_aktif, akhir, nama, tgl_aktif, ada_tutup)) for nama, fn in MODEL]
    nama0, fn0, mae0, rmse0 = hasil[0]
    terbaik = min(hasil[1:], key=lambda r: r[2])
    if terbaik[2] < mae0 * AMBANG:
        nama, fn, mae, rmse = terbaik
    else:
        nama, fn, mae, rmse = nama0, fn0, mae0, rmse0

    if n_buka == 0:
        fc = [0.0] * horizon
    elif nama == "Pola mingguan":
        tgl_depan = [
            akhir + timedelta(days=k)
            for k in range(1, horizon + 1)
            if buka_depan is None or buka_depan[k - 1]
        ]
        fc = _petakan_masa_depan(_musiman_tgl(y_aktif, tgl_aktif, tgl_depan, ada_tutup=ada_tutup))
    else:
        fc = _petakan_masa_depan(fn(y_aktif, n_buka, akhir))
    return Ramalan(nama, fc, rmse, mae, mae0)
