from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import Pengguna, pengguna_aktif
from ..nlq.pipeline import tanya
from ..schemas import AIReplyOut, ChatIn

router = APIRouter(tags=["chat"])


@router.post("/chat", response_model=AIReplyOut, response_model_exclude_none=True)
def chat(body: ChatIn, db: Session = Depends(get_db), u: Pengguna = Depends(pengguna_aktif)):
    """Text-to-SQL: pertanyaan bahasa natural -> SELECT read-only dibatasi ke perusahaan pengguna."""
    return tanya(db, u, body.pertanyaan)
