from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    secret_key: str
    token_hari: int = 7

    # Foto barang dan berkas impor disimpan sebagai file di folder ini (relatif terhadap folder backend)
    upload_dir: str = "uploads"
    maks_foto_mb: int = 6
    maks_impor_mb: int = 10
    maks_baris_impor: int = 50000

    # Chat AI (Text-to-SQL) memakai model lokal lewat Ollama
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:7b"
    nlq_timeout_llm: int = 60        # detik menunggu model
    nlq_timeout_sql_ms: int = 5000   # batas waktu eksekusi SQL (milidetik)
    nlq_maks_baris: int = 200

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()