"""Foundation tests for config defaults, database pragmas, and health check."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest
from sqlalchemy import text

from config import Settings
from database import create_db_engine
from main import create_app


def test_settings_defaults_and_validation() -> None:
    s = Settings(_env_file=None)
    assert s.DATABASE_URL == "sqlite:///./fairfood.db"
    assert s.JWT_ALGORITHM == "HS256"
    assert s.ACCESS_TOKEN_EXPIRE_MINUTES == 60
    assert s.REFRESH_TOKEN_EXPIRE_DAYS == 7
    assert s.SCHEDULER_INTERVAL_SECONDS == 5
    assert s.DEFAULT_CITY_SPEED_KMPH == 22.0
    assert s.MAX_OTP_ATTEMPTS == 5
    assert s.cors_origins_list == ["http://localhost:3000"]

    with pytest.raises(ValidationError):
        Settings(_env_file=None, JWT_SECRET_KEY="short")

    with pytest.raises(ValidationError):
        Settings(_env_file=None, DEFAULT_CITY_SPEED_KMPH=0)


def test_sqlite_engine_enables_wal_and_foreign_keys(tmp_path: Path) -> None:
    db_path = tmp_path / "pragmas_test.db"
    engine = create_db_engine(f"sqlite:///{db_path.as_posix()}")
    try:
        with engine.connect() as conn:
            assert str(conn.execute(text("PRAGMA journal_mode")).scalar_one()).lower() == "wal"
            assert conn.execute(text("PRAGMA foreign_keys")).scalar_one() == 1
    finally:
        engine.dispose()


def test_health_endpoint() -> None:
    app = create_app(init_db=False)
    with TestClient(app) as client:
        resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
