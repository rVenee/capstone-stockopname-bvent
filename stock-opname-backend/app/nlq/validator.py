"""Validator SQL untuk Chat AI.

Semua SQL buatan model bahasa HARUS lolos di sini sebelum dijalankan.
Prinsip: tolak jika ragu (fail-closed). Hanya satu perintah SELECT yang
membaca view v_* yang diizinkan.
"""
import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

TABEL_BOLEH = {"v_barang", "v_transaksi", "v_penjualan_harian", "v_opname"}
MAKS_BARIS = 200

# Fungsi yang tidak dikenal sqlglot (exp.Anonymous) ditolak kecuali ada di sini.
FUNGSI_ANONIM_BOLEH = {"age", "date_part", "nullif", "coalesce", "greatest", "least", "round"}

_SET_OP = getattr(exp, "SetOperation", exp.Union)

_DILARANG = tuple(
    getattr(exp, n)
    for n in (
        "Insert", "Update", "Delete", "Drop", "Create", "Alter", "AlterTable", "Merge",
        "Command", "Copy", "Set", "Use", "Transaction", "Commit", "Rollback", "Grant",
        "TruncateTable", "Into", "Lock", "Pragma", "Analyze", "Describe", "Show",
    )
    if hasattr(exp, n)
)


class SqlDitolak(Exception):
    """SQL tidak lolos pemeriksaan keamanan."""


def _batasi_baris(node: exp.Expression, maks: int) -> exp.Expression:
    if isinstance(node, _SET_OP):
        return exp.select("*").from_(node.subquery("_q")).limit(maks)
    lim = node.args.get("limit")
    if lim is not None:
        nilai = lim.expression
        if isinstance(nilai, exp.Literal) and nilai.is_int and int(nilai.name) <= maks:
            return node
    return node.limit(maks)


def validasi(sql: str, maks_baris: int = MAKS_BARIS) -> str:
    """Mengembalikan SQL yang sudah dinormalkan + dibatasi baris, atau melempar SqlDitolak."""
    if not sql or not sql.strip():
        raise SqlDitolak("SQL kosong.")
    try:
        pohon = sqlglot.parse(sql.strip(), read="postgres")
    except SqlglotError:
        raise SqlDitolak("SQL tidak dapat dibaca.")
    pohon = [p for p in pohon if p is not None]
    if len(pohon) != 1:
        raise SqlDitolak("Hanya satu perintah SQL yang diizinkan.")
    node = pohon[0]

    if not isinstance(node, (exp.Select, _SET_OP)):
        raise SqlDitolak("Hanya perintah SELECT yang diizinkan.")

    cte = {c.alias.lower() for c in node.find_all(exp.CTE) if c.alias}

    for n in node.walk():
        if isinstance(n, _DILARANG):
            raise SqlDitolak("Perintah yang mengubah data atau struktur database diblokir.")
        if isinstance(n, exp.Table):
            nama = (n.name or "").lower()
            if n.args.get("db") or n.args.get("catalog"):
                raise SqlDitolak("Akses ke skema lain diblokir.")
            if not isinstance(n.this, exp.Identifier):
                raise SqlDitolak("Sumber data tidak diizinkan.")
            if nama not in TABEL_BOLEH and nama not in cte:
                raise SqlDitolak(f"Tabel '{nama}' tidak diizinkan.")
        elif isinstance(n, exp.Anonymous):
            if str(n.name).lower() not in FUNGSI_ANONIM_BOLEH:
                raise SqlDitolak(f"Fungsi '{n.name}' tidak diizinkan.")
        elif isinstance(n, (exp.Func,)) and type(n).__name__ in {
            "ExplodingGenerateSeries", "GenerateSeries", "Unnest", "Explode",
        }:
            raise SqlDitolak("Fungsi pembangkit baris tidak diizinkan.")

    return _batasi_baris(node, maks_baris).sql(dialect="postgres", pretty=True)
