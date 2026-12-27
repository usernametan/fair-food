"""Environment settings loaded via pydantic-settings."""

from __future__ import annotations

from functools import lru_cache
import os
from pathlib import Path
import tempfile

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent


def is_vercel_runtime() -> bool:
    return os.getenv("VERCEL") == "1" or bool(os.getenv("VERCEL_ENV"))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = "sqlite:///./fairfood.db"
    REDIS_URL: str = ""

    JWT_SECRET_KEY: str = Field(
        default="dev-only-override-via-env-at-least-32-bytes-long",
        min_length=16,
    )
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=60, ge=1)
    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(default=7, ge=1)

    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    RUN_SCHEDULER: bool = True
    SCHEDULER_INTERVAL_SECONDS: int = Field(default=5, ge=1)
    SEED_DB: bool = True

    USE_OSRM: bool = False
    OSRM_BASE_URL: str = "https://router.project-osrm.org"
    DEFAULT_CITY_SPEED_KMPH: float = Field(default=22.0, gt=0.0)

    MAX_OTP_ATTEMPTS: int = Field(default=5, ge=1)
    LOG_LEVEL: str = "INFO"

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_vercel(self) -> bool:
        return is_vercel_runtime()

    @property
    def effective_database_url(self) -> str:
        # On Vercel serverless, the project directory is read-only; fall back to /tmp
        # when using the default local SQLite URL so demo deployments boot cleanly.
        if self.is_vercel and self.DATABASE_URL == "sqlite:///./fairfood.db":
            tmp_db = Path(tempfile.gettempdir()) / "fairfood.db"
            return f"sqlite:///{tmp_db}"
        url = self.DATABASE_URL
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://") :]
        return url

    def resolve_uploads_dir(self) -> Path:
        if self.is_vercel:
            target = Path(tempfile.gettempdir()) / "fairfood-uploads"
            target.mkdir(parents=True, exist_ok=True)
            return target
        target = BACKEND_DIR / "uploads"
        try:
            target.mkdir(parents=True, exist_ok=True)
            return target
        except OSError:
            fallback = Path(tempfile.gettempdir()) / "fairfood-uploads"
            fallback.mkdir(parents=True, exist_ok=True)
            return fallback


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
