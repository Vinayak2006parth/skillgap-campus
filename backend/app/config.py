from pathlib import Path
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """Application settings loaded from the root .env file."""

    scrapingdog_api_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    supabase_url: Optional[str] = None
    supabase_key: Optional[str] = None
    supabase_anon_key: Optional[str] = None
    supabase_jwt_secret: Optional[str] = None
    database_url: Optional[str] = None
    openai_api_key: str = ""
    resend_api_key: str = ""
    google_client_id: Optional[str] = None

    backend_port: int = 8000
    next_public_api_url: str = "http://localhost:8000"

    cache_dir: Path = BACKEND_DIR / "cache"
    db_path: Path = BACKEND_DIR / "data" / "skillgap.db"

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
settings.cache_dir.mkdir(parents=True, exist_ok=True)
settings.db_path.parent.mkdir(parents=True, exist_ok=True)
