"""Penalaran rekomendasi: LLM lokal (Ollama, Qwen2.5:7b) merangkai angka dari mesin prediksi
menjadi kalimat alasan berbahasa Indonesia untuk admin gudang.

Prinsip:
  - LLM TIDAK menghitung apa pun. Semua angka (hari, tren, jumlah) berasal dari mesin prediksi.
  - Keluaran LLM dicek: bila memuat angka yang tidak ada di data, kalimatnya dibuang
    (anti-halusinasi) dan teks template dipakai.
  - Tidak pernah memblokir daftar rekomendasi: hasil LLM disimpan di cache; barang yang belum
    ada di cache memakai teks template dulu, sementara LLM menulisnya di latar belakang.
"""
from __future__ import annotations

import logging
import re
import threading
from datetime import datetime
from zoneinfo import ZoneInfo

from .nlq import llm

ZONA = ZoneInfo("Asia/Jakarta")

JUMLAH_LATAR = 20     # berapa barang teratas yang ditulis di latar belakang per permintaan
MAKS_CACHE = 5000

SISTEM = (
    "Kamu asisten gudang. Tulis 1-2 kalimat bahasa Indonesia yang natural dan ringkas sebagai alasan "
    "rekomendasi restock, hanya berdasarkan data yang diberikan. Sebutkan nama barang, kapan stok menyentuh "
    "batas minimum (atau sudah di bawahnya), tren penjualan bila ada, dan jumlah yang disarankan beserta satuannya. "
    "DILARANG menambah angka yang tidak ada di data. Tanpa pembuka, tanpa markdown."
)
CONTOH_FAKTA = (
    '{"nama":"Beras","satuan":"kg","stok":25,"stok_minimum":20,"hari_ke_minimum":3,"tren_persen":15,'
    '"perkiraan_per_hari":4.2,"jumlah_disarankan":50,"batas_pesan":"18 Nov","status":"Segera"}'
)
CONTOH_JAWAB = ("Stok Beras diprediksi menyentuh batas minimum dalam 3 hari dengan tren penjualan naik 15%. "
                "Disarankan restock 50 kg sebelum 18 Nov.")

_cache: dict[tuple, str] = {}
_sibuk: set[int] = set()
_kunci = threading.Lock()


def _norm(x: str) -> str:
    x = x.replace(",", ".")
    return x[:-2] if x.endswith(".0") else x


def _angka_di(teks: str) -> set[str]:
    return {_norm(n) for n in re.findall(r"\d+(?:[.,]\d+)?", teks)}


def _boleh(fakta: dict) -> set[str]:
    ok = set()
    for v in fakta.values():
        if isinstance(v, (int, float)):
            ok |= {_norm(f"{v:.0f}"), _norm(f"{v:.1f}"), _norm(f"{v:.2f}".rstrip("0").rstrip("."))}
        ok |= _angka_di(str(v))
    return ok


def valid(teks: str, fakta: dict) -> bool:
    if not teks or len(teks) > 320 or teks.count("\n") > 1:
        return False
    return _angka_di(teks) <= _boleh(fakta)


def _kunci_cache(pid: int, bid: int, fakta: dict) -> tuple:
    return (pid, bid, datetime.now(ZONA).date().isoformat(), tuple(sorted((k, str(v)) for k, v in fakta.items())))


def _tulis(fakta: dict, timeout: int) -> str | None:
    import json
    msgs = [
        {"role": "system", "content": SISTEM},
        {"role": "user", "content": CONTOH_FAKTA}, {"role": "assistant", "content": CONTOH_JAWAB},
        {"role": "user", "content": json.dumps(fakta, ensure_ascii=False)},
    ]
    try:
        teks = llm.tulis(msgs, timeout=timeout).strip().strip('"')
    except llm.LlmGagal:
        return None
    return teks if valid(teks, fakta) else None


def _simpan(k: tuple, teks: str) -> None:
    with _kunci:
        if len(_cache) >= MAKS_CACHE:
            _cache.clear()
        _cache[k] = teks


def sinkron(pid: int, bid: int, fakta: dict, timeout: int = 20) -> str | None:
    """Untuk satu barang (halaman detail): cache dulu, bila belum ada tunggu LLM sampai `timeout`."""
    k = _kunci_cache(pid, bid, fakta)
    if k in _cache:
        return _cache[k]
    teks = _tulis(fakta, timeout)
    if teks:
        _simpan(k, teks)
    return teks


def banyak(pid: int, daftar: list[tuple[int, dict]]) -> dict[int, str]:
    """Untuk daftar rekomendasi: kembalikan yang sudah ada di cache; sisanya (teratas) ditulis di latar belakang."""
    hasil, belum = {}, []
    for bid, fakta in daftar:
        k = _kunci_cache(pid, bid, fakta)
        if k in _cache:
            hasil[bid] = _cache[k]
        else:
            belum.append((bid, fakta, k))
    belum = belum[:JUMLAH_LATAR]
    if belum:
        with _kunci:
            if pid in _sibuk:
                return hasil
            _sibuk.add(pid)

        def kerja():
            try:
                for bid, fakta, k in belum:
                    teks = _tulis(fakta, timeout=20)
                    if teks:
                        _simpan(k, teks)
            finally:
                _sibuk.discard(pid)

        threading.Thread(target=kerja, daemon=True).start()
    return hasil
