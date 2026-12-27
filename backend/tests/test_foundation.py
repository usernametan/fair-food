"""Foundation tests for config, ORM schema, pragmas, repositories, and health check."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
import time
from typing import Any

from fastapi.testclient import TestClient
import httpx
from pydantic import ValidationError
import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from config import Settings
from database import create_db_engine, get_db, init_db_tables, utcnow
from main import create_app
from models import (
    Allocation,
    AllocationStatus,
    BatchRequest,
    BatchStatus,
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
from seed import seed_database
from service.notifications import create_notification
from service.realtime import RealtimeHub, build_safe_event
from service.routing import estimate_route, haversine_km
from service.scheduler import run_scheduler_tick


def test_settings_defaults_and_validation() -> None:
    s = Settings(_env_file=None)
    assert s.DATABASE_URL == "sqlite:///./fairfood.db"
    assert s.JWT_ALGORITHM == "HS256"
    assert s.ACCESS_TOKEN_EXPIRE_MINUTES == 60
    assert s.REFRESH_TOKEN_EXPIRE_DAYS == 7
    assert s.SCHEDULER_INTERVAL_SECONDS == 5
    assert s.DEFAULT_CITY_SPEED_KMPH == 22.0
    assert s.MAX_OTP_ATTEMPTS == 5
    assert s.cors_origins_list == ["http://localhost:3000", "http://127.0.0.1:3000"]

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


def test_health_and_websocket_ping(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}

    with client.websocket_connect("/ws") as ws:
        ws.send_text("ping")
        assert ws.receive_json() == {"event": "pong"}


def test_routing_haversine_osrm_and_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    assert haversine_km(12.9716, 77.5946, 12.9716, 77.5946) == pytest.approx(0.0, abs=1e-6)
    est = estimate_route(12.9756, 77.6066, 12.9784, 77.6408, use_osrm=False, speed_kmph=22.0)
    assert est.source == "haversine"
    assert 3.0 < est.distance_km < 5.0

    class _OkResp:
        status_code = 200

        def json(self) -> dict[str, Any]:
            return {"code": "Ok", "routes": [{"distance": 4500.0, "duration": 720.0}]}

    monkeypatch.setattr(httpx, "get", lambda url, timeout=2.5: _OkResp())
    osrm_est = estimate_route(12.97, 77.59, 12.98, 77.63, use_osrm=True)
    assert osrm_est.source == "osrm" and osrm_est.distance_km == 4.5 and osrm_est.eta_minutes == 12.0

    def _boom(url: str, timeout: float = 2.5) -> None:
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(httpx, "get", _boom)
    fb = estimate_route(12.97, 77.59, 12.98, 77.63, use_osrm=True)
    assert fb.source == "haversine"


@pytest.mark.asyncio
async def test_realtime_sanitization_and_notifications(
    db_session: Session, admin_user: User
) -> None:
    safe = build_safe_event(
        "batch.allocated",
        {
            "batch_id": 5,
            "status": "allocated",
            "priority_score": 92.1,
            "score_breakdown_json": {"urgency": 98},
            "pickup_code": "1234",
        },
    )
    assert safe["batch_id"] == 5
    assert "priority_score" not in safe
    assert "score_breakdown_json" not in safe
    assert "pickup_code" not in safe

    hub = RealtimeHub()
    received: list[dict[str, Any]] = []

    class _WS:
        async def accept(self) -> None:
            pass

        async def send_json(self, msg: dict[str, Any]) -> None:
            received.append(msg)

    await hub.connect(_WS())  # type: ignore[arg-type]
    await hub.broadcast_event("batch.created", {"batch_id": 9, "weight_urgency": 0.25})
    assert len(received) == 1
    assert "weight_urgency" not in received[0]

    notif = create_notification(
        db_session, user_id=admin_user.id, title="Hi", body="Body", notif_type="info"
    )
    db_session.commit()
    assert notif.id is not None


def test_scheduler_tick_and_live_background_loop(tmp_path: Path) -> None:
    db_file = tmp_path / "sched.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    init_db_tables(engine)
    TestSession = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )

    try:
        with TestSession() as db:
            db.add(EngineConfig(id=1))
            p_u = user_repo.create_user(
                db, User(email="ps@example.com", password_hash="h", full_name="P", role=UserRole.provider)
            )
            t_u = user_repo.create_user(
                db, User(email="ts@example.com", password_hash="h", full_name="T", role=UserRole.taker)
            )
            p = user_repo.create_provider_profile(
                db,
                ProviderProfile(
                    user_id=p_u.id,
                    organization_name="Hotel S",
                    provider_type=ProviderType.hotel,
                    latitude=12.975,
                    longitude=77.605,
                ),
            )
            t = user_repo.create_taker_profile(
                db,
                TakerProfile(
                    user_id=t_u.id,
                    organization_name="NGO S",
                    taker_type=TakerType.ngo,
                    latitude=12.976,
                    longitude=77.606,
                    max_capacity_meals=80,
                ),
            )
            now = utcnow()
            past_batch = batch_repo.create_batch(
                db,
                FoodBatch(
                    provider_id=p.id,
                    title="Past Pickup Batch",
                    dietary_type=DietaryType.veg,
                    total_quantity=20,
                    remaining_quantity=20,
                    prepared_at=now - timedelta(hours=3),
                    pickup_end=now - timedelta(minutes=5),
                    request_window_ends_at=now - timedelta(hours=2),
                    pickup_address="MG Road",
                    latitude=12.975,
                    longitude=77.605,
                    safety_confirmed=True,
                ),
            )
            db.commit()
            tick = run_scheduler_tick(db, now=now)
            assert tick["batches_processed"] == 1
            assert tick["batches_expired"] == 1
            db.refresh(past_batch)
            assert past_batch.status == BatchStatus.expired

            live_batch = batch_repo.create_batch(
                db,
                FoodBatch(
                    provider_id=p.id,
                    title="Live Loop Batch",
                    dietary_type=DietaryType.veg,
                    total_quantity=40,
                    remaining_quantity=40,
                    prepared_at=now - timedelta(minutes=15),
                    pickup_end=now + timedelta(hours=2),
                    request_window_ends_at=now - timedelta(seconds=5),
                    pickup_address="MG Road",
                    latitude=12.975,
                    longitude=77.605,
                    safety_confirmed=True,
                ),
            )
            batch_repo.create_batch_request(
                db,
                BatchRequest(
                    batch_id=live_batch.id,
                    taker_id=t.id,
                    requested_meals=40,
                    urgency_level=UrgencyLevel.immediate,
                    needed_by=now + timedelta(hours=1),
                ),
            )
            db.commit()
            live_batch_id = live_batch.id

        app = create_app(
            init_db=False,
            enable_seed=False,
            enable_scheduler=True,
            scheduler_interval_seconds=0.1,
            session_factory=TestSession,
        )

        def _override():
            with TestSession() as db:
                yield db

        app.dependency_overrides[get_db] = _override

        with TestClient(app):
            allocated = False
            for _ in range(25):
                time.sleep(0.1)
                with TestSession() as db:
                    refreshed = batch_repo.get_batch_by_id(db, live_batch_id)
                    if refreshed is not None and refreshed.status in (
                        BatchStatus.allocated,
                        BatchStatus.partially_allocated,
                    ):
                        allocated = True
                        break
            assert allocated is True
    finally:
        engine.dispose()


def test_seed_idempotent_and_lifespan_startup(tmp_path: Path) -> None:
    db_file = tmp_path / "seed_test.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    init_db_tables(engine)
    TestSession = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )

    try:
        with TestSession() as db:
            first = seed_database(db)
            second = seed_database(db)
            assert first["created_users"] == 6 and first["created_batches"] == 2
            assert second["created_users"] == 0 and second["created_batches"] == 0
            assert user_repo.count_users(db) == 6
            assert batch_repo.count_batches(db) == 2

        app = create_app(
            init_db=False,
            enable_seed=True,
            enable_scheduler=False,
            session_factory=TestSession,
        )
        with TestClient(app) as c:
            assert c.get("/health").status_code == 200
        with TestSession() as db:
            assert user_repo.count_users(db) == 6
            assert batch_repo.count_batches(db) == 2
    finally:
        engine.dispose()
