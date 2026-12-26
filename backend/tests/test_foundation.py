"""Foundation tests for config, ORM schema, pragmas, repositories, and health check."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from config import Settings
from database import create_db_engine, init_db_tables, utcnow
from main import create_app
from models import (
    Allocation,
    AllocationStatus,
    BatchRequest,
    DietaryType,
    EngineConfig,
    FoodBatch,
    ProviderProfile,
    ProviderType,
    TakerProfile,
    TakerType,
    UrgencyLevel,
    User,
    UserRole,
)
from repo import allocation_repo, batch_repo, engine_repo, user_repo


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


def test_create_all_tables_pragmas_and_unique_constraints(tmp_path: Path) -> None:
    db_path = tmp_path / "schema_test.db"
    engine = create_db_engine(f"sqlite:///{db_path.as_posix()}")
    init_db_tables(engine)

    tables = set(inspect(engine).get_table_names())
    expected_tables = {
        "users",
        "provider_profiles",
        "taker_profiles",
        "food_batches",
        "batch_requests",
        "allocations",
        "engine_config",
        "audit_logs",
        "feedback",
        "fairness_ledger",
        "notifications",
    }
    assert expected_tables.issubset(tables)

    with engine.connect() as conn:
        assert str(conn.execute(text("PRAGMA journal_mode")).scalar_one()).lower() == "wal"
        assert conn.execute(text("PRAGMA foreign_keys")).scalar_one() == 1

    SessionLocalTest = sessionmaker(bind=engine, future=True)
    with SessionLocalTest() as db:
        db.add(EngineConfig(id=1))
        p_u = user_repo.create_user(
            db,
            User(
                email="prov@example.com",
                password_hash="h",
                full_name="P",
                role=UserRole.provider,
            ),
        )
        t_u = user_repo.create_user(
            db,
            User(
                email="taker@example.com",
                password_hash="h",
                full_name="T",
                role=UserRole.taker,
            ),
        )

        p = user_repo.create_provider_profile(
            db,
            ProviderProfile(
                user_id=p_u.id,
                organization_name="Hotel",
                provider_type=ProviderType.hotel,
                latitude=12.97,
                longitude=77.59,
            ),
        )
        t = user_repo.create_taker_profile(
            db,
            TakerProfile(
                user_id=t_u.id,
                organization_name="NGO",
                taker_type=TakerType.ngo,
                latitude=12.98,
                longitude=77.60,
            ),
        )

        now = utcnow()
        batch = batch_repo.create_batch(
            db,
            FoodBatch(
                provider_id=p.id,
                title="Veg Biryani",
                dietary_type=DietaryType.veg,
                total_quantity=50,
                remaining_quantity=50,
                prepared_at=now,
                pickup_end=now + timedelta(hours=2),
                request_window_ends_at=now + timedelta(minutes=10),
                pickup_address="123 Main St",
                latitude=12.97,
                longitude=77.59,
                safety_confirmed=True,
            ),
        )

        batch_repo.create_batch_request(
            db,
            BatchRequest(
                batch_id=batch.id,
                taker_id=t.id,
                requested_meals=25,
                urgency_level=UrgencyLevel.immediate,
                needed_by=now + timedelta(hours=1),
            ),
        )
        db.commit()

        reloaded = batch_repo.get_batch_by_id(db, batch.id)
        assert reloaded is not None and reloaded.created_at.tzinfo is not None

        with pytest.raises(IntegrityError):
            batch_repo.create_batch_request(
                db,
                BatchRequest(
                    batch_id=batch.id,
                    taker_id=t.id,
                    requested_meals=10,
                    urgency_level=UrgencyLevel.soon,
                    needed_by=now + timedelta(hours=1),
                ),
            )
            db.commit()
        db.rollback()
    engine.dispose()


def test_repository_queries(db_session: Session) -> None:
    cfg = engine_repo.get_or_create_engine_config(db_session)
    assert cfg.id == 1 and cfg.request_window_minutes == 10

    p_u = user_repo.create_user(
        db_session,
        User(email="p_repo@example.com", password_hash="h", full_name="P", role=UserRole.provider),
    )
    t_u = user_repo.create_user(
        db_session,
        User(email="t_repo@example.com", password_hash="h", full_name="T", role=UserRole.taker),
    )
    p = user_repo.create_provider_profile(
        db_session,
        ProviderProfile(
            user_id=p_u.id,
            organization_name="Kitchen",
            provider_type=ProviderType.restaurant,
            latitude=12.97,
            longitude=77.60,
        ),
    )
    t = user_repo.create_taker_profile(
        db_session,
        TakerProfile(
            user_id=t_u.id,
            organization_name="Shelter",
            taker_type=TakerType.shelter,
            latitude=12.98,
            longitude=77.61,
        ),
    )
    now = utcnow()
    batch = batch_repo.create_batch(
        db_session,
        FoodBatch(
            provider_id=p.id,
            title="Meals",
            dietary_type=DietaryType.veg,
            total_quantity=40,
            remaining_quantity=40,
            prepared_at=now,
            pickup_end=now + timedelta(hours=2),
            request_window_ends_at=now + timedelta(minutes=10),
            pickup_address="Road",
            latitude=12.97,
            longitude=77.60,
            safety_confirmed=True,
        ),
    )
    allocation_repo.create_allocation(
        db_session,
        Allocation(
            batch_id=batch.id,
            taker_id=t.id,
            allocated_meals=20,
            pickup_code="1234",
            status=AllocationStatus.awaiting_confirmation,
            confirm_expires_at=now + timedelta(minutes=5),
        ),
    )
    db_session.commit()

    assert user_repo.count_users(db_session) == 2
    assert batch_repo.count_batches(db_session) == 1
    assert allocation_repo.sum_active_allocated_meals(db_session, batch.id) == 20
    assert allocation_repo.sum_taker_reserved_meals(db_session, t.id) == 20


def test_health_endpoint(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
