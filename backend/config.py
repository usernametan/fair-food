"""Environment settings loaded via pydantic-settings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent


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


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
