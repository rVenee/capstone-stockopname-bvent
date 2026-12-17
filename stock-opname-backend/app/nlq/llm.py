"""Pemanggil model lokal Ollama (tanpa dependensi tambahan)."""
import json
import re
import urllib.error
import urllib.request

from ..config import settings
from .skema import pesan_awal


class LlmGagal(Exception):
    pass


def _panggil(messages: list[dict], timeout: int | None = None, opsi: dict | None = None) -> str:
    body = json.dumps({
        "model": settings.ollama_model,
        "messages": messages,
        "stream": False,
        "options": {"temperature": 0, "num_ctx": 4096, **(opsi or {})},
        "keep_alive": "30m",
    }).encode()
    req = urllib.request.Request(
        settings.ollama_url.rstrip("/") + "/api/chat",
        data=body, headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout or settings.nlq_timeout_llm) as r:
            return json.loads(r.read())["message"]["content"]
    except (urllib.error.URLError, TimeoutError, KeyError, json.JSONDecodeError, OSError) as e:
        raise LlmGagal(str(e))


def ekstrak_sql(teks: str) -> str:
    """Mengambil SQL dari jawaban model (dengan/tanpa pagar ```sql)."""
    m = re.search(r"```(?:sql)?\s*(.*?)```", teks, re.S | re.I)
    if m:
        teks = m.group(1)
    teks = teks.strip()
    m = re.search(r"\b(with|select)\b", teks, re.I)
    return teks[m.start():].strip() if m else teks


def hasilkan_sql(pertanyaan: str, galat: str | None = None, sql_lama: str | None = None) -> str:
    """Mengembalikan SQL mentah (belum divalidasi), atau 'TIDAK_BISA'."""
    jawab = _panggil(pesan_awal(pertanyaan, galat, sql_lama)).strip()
    if "TIDAK_BISA" in jawab.upper():
        return "TIDAK_BISA"
    return ekstrak_sql(jawab)


def tulis(messages: list[dict], timeout: int = 20, maks_token: int = 120) -> str:
    """Teks bebas singkat (dipakai untuk kalimat alasan restock)."""
    return _panggil(messages, timeout=timeout, opsi={"num_predict": maks_token}).strip()
