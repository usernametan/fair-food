"""Shared pytest fixtures for isolated SQLite test databases and FastAPI TestClient."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session, sessionmaker

from database import create_db_engine, get_db, init_db_tables
from main import create_app
from models import EngineConfig, User, UserRole
from security import hash_password

FORBIDDEN_ENGINE_KEYS = {
    "priority_score",
    "score_breakdown_json",
    "quality_score",
    "reliability_score",
    "weight_urgency",
    "weight_demand",
    "weight_fairness",
    "weight_travel",
    "weight_quality",
    "weight_reliability",
    "split_penalty_k",
    "logistics_weight_mu",
    "solver_scenario",
    "single_objective",
    "multi_objective",
}


def collect_keys(obj: object) -> set[str]:
    """Recursively collect all dictionary keys from a JSON payload for leak assertions."""
    keys: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            keys.add(str(k))
            keys.update(collect_keys(v))
    elif isinstance(obj, list):
        for item in obj:
            keys.update(collect_keys(item))
    return keys


@pytest.fixture()
def db_session(tmp_path: Path) -> Generator[Session, None, None]:
    db_file = tmp_path / "test_fairfood.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    init_db_tables(engine)
    SessionTesting = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    session = SessionTesting()
    session.add(EngineConfig(id=1))
    session.commit()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    app = create_app(init_db=False, enable_seed=False, enable_scheduler=False)

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def admin_user(db_session: Session) -> User:
    user = User(
        email="admin@fairfood.org",
        password_hash=hash_password("AdminPass123!"),
        full_name="System Admin",
        role=UserRole.admin,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user
