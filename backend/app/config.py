from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "meetmind"
    jwt_secret: str = ""
    jwt_expire_minutes: int = 1440

    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"
    openai_api_key: str = ""
    openai_model: str = ""

    whisper_model: str = "small"
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"

    enable_diarization: bool = False
    hf_token: str = ""

    embedding_model: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    chroma_path: str = "./data/chroma"

    storage_backend: str = "local"
    storage_path: str = "./data/audio"
    s3_bucket: str = ""
    s3_endpoint_url: str = ""

    max_chunk_mb: int = 15
    max_upload_mb: int = 500
    file_chunk_seconds: int = 60
    retention_days: int = 0

    cors_origins: str = "http://localhost:5173"
    run_worker_in_api: bool = True

    @property
    def llm_configured(self) -> bool:
        if self.llm_provider == "gemini":
            return bool(self.gemini_api_key)
        if self.llm_provider == "openai":
            return bool(self.openai_api_key and self.openai_model)
        return False


@lru_cache
def get_settings() -> Settings:
    return Settings()
