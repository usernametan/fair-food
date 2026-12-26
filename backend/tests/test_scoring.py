"""Unit tests for 6-factor priority scoring, rolling decayed fairness, and Bayesian updates."""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from database import utcnow
from models import (
    Allocation,
    AllocationStatus,
    BatchRequest,
    DietaryType,
    Feedback,
    FoodBatch,
    ProviderProfile,
    ProviderType,
    TakerProfile,
    TakerType,
    UrgencyLevel,
    User,
    UserRole,
)
from repo import engine_repo
from security import hash_password
from service.fairness import (
    compute_decayed_fairness_scores,
    recalculate_provider_quality_score,
    recalculate_taker_reliability_score,
    record_fairness_delta,
)
from service.scoring import compute_priority_score


def _seed_entities(db: Session):
    p_user = User(
        email="prov@example.com",
        password_hash=hash_password("Pass1234!"),
        full_name="Provider",
        role=UserRole.provider,
    )
    t1_user = User(
        email="taker1@example.com",
        password_hash=hash_password("Pass1234!"),
        full_name="Taker 1",
        role=UserRole.taker,
    )
    t2_user = User(
        email="taker2@example.com",
        password_hash=hash_password("Pass1234!"),
        full_name="Taker 2",
        role=UserRole.taker,
    )
    db.add_all([p_user, t1_user, t2_user])
    db.flush()

    provider = ProviderProfile(
        user_id=p_user.id,
        organization_name="City Hotel",
        provider_type=ProviderType.hotel,
        latitude=12.975,
        longitude=77.605,
    )
    t1 = TakerProfile(
        user_id=t1_user.id,
        organization_name="NGO One",
        taker_type=TakerType.ngo,
        latitude=12.976,
        longitude=77.606,
        typical_beneficiaries=50,
        max_capacity_meals=100,
    )
    t2 = TakerProfile(
        user_id=t2_user.id,
        organization_name="NGO Two",
        taker_type=TakerType.shelter,
        latitude=12.976,
        longitude=77.606,
        typical_beneficiaries=50,
        max_capacity_meals=100,
    )
    db.add_all([provider, t1, t2])
    db.commit()
    return provider, t1, t2


def test_new_orgs_neutral_priors_and_clamped_factors(db_session: Session) -> None:
    provider, t1, t2 = _seed_entities(db_session)
    config = engine_repo.get_or_create_engine_config(db_session)

    fairness_map = compute_decayed_fairness_scores(db_session, [t1, t2], config)
    assert fairness_map[t1.id].fairness_score == 50.0
    assert fairness_map[t2.id].fairness_score == 50.0
    assert provider.quality_score == 75.0
    assert t1.reliability_score == 75.0

    now = utcnow()
    batch = FoodBatch(
        provider_id=provider.id,
        title="Meal Box",
        dietary_type=DietaryType.veg,
        total_quantity=60,
        remaining_quantity=60,
        prepared_at=now,
        pickup_end=now + timedelta(hours=2),
        request_window_ends_at=now + timedelta(minutes=10),
        pickup_address="Addr",
        latitude=12.975,
        longitude=77.605,
        safety_confirmed=True,
    )
    db_session.add(batch)
    db_session.flush()
    req = BatchRequest(
        batch_id=batch.id,
        taker_id=t1.id,
        requested_meals=60,
        urgency_level=UrgencyLevel.immediate,
        needed_by=now + timedelta(minutes=20),
    )
    db_session.add(req)
    db_session.commit()

    bd = compute_priority_score(
        batch=batch,
        provider=provider,
        request=req,
        taker=t1,
        cap_meals=60,
        eta_minutes=10.0,
        fairness_metrics=fairness_map[t1.id],
        config=config,
        now=now,
    )
    for val in (
        bd.urgency,
        bd.demand_match,
        bd.fairness,
        bd.travel_efficiency,
        bd.provider_quality,
        bd.taker_reliability,
        bd.priority_score,
    ):
        assert 0.0 <= val <= 100.0
    assert bd.urgency == 98.0


def test_underserved_fairness_and_exponential_decay(db_session: Session) -> None:
    _, t1, t2 = _seed_entities(db_session)
    config = engine_repo.get_or_create_engine_config(db_session)
    today = utcnow().date()

    record_fairness_delta(db_session, t1.id, meals_received=100, period_date=today)
    db_session.commit()

    metrics = compute_decayed_fairness_scores(db_session, [t1, t2], config, as_of_date=today)
    assert metrics[t2.id].fairness_score == 100.0
    assert metrics[t1.id].fairness_score == 0.0

    # 200 meals 7 days ago decays with half-life 7d -> 100 effective meals, equalizing shares
    record_fairness_delta(
        db_session, t2.id, meals_received=200, period_date=today - timedelta(days=7)
    )
    db_session.commit()

    eq = compute_decayed_fairness_scores(db_session, [t1, t2], config, as_of_date=today)
    assert eq[t1.id].fairness_score == 50.0
    assert eq[t2.id].fairness_score == 50.0


def test_bayesian_quality_and_reliability_updates(db_session: Session) -> None:
    provider, t1, _ = _seed_entities(db_session)
    now = utcnow()
    batch = FoodBatch(
        provider_id=provider.id,
        title="Dinner",
        dietary_type=DietaryType.veg,
        total_quantity=40,
        remaining_quantity=0,
        prepared_at=now,
        pickup_end=now + timedelta(hours=2),
        request_window_ends_at=now + timedelta(minutes=10),
        pickup_address="Addr",
        latitude=12.975,
        longitude=77.605,
        safety_confirmed=True,
    )
    db_session.add(batch)
    db_session.flush()
    alloc = Allocation(
        batch_id=batch.id,
        taker_id=t1.id,
        allocated_meals=40,
        pickup_code="4321",
        status=AllocationStatus.collected,
    )
    db_session.add(alloc)
    db_session.flush()

    db_session.add(
        Feedback(
            allocation_id=alloc.id,
            author_id=t1.user_id,
            target_role="provider",
            freshness_rating=5,
            quality_rating=5,
            packaging_rating=5,
            accuracy_rating=5,
        )
    )
    db_session.flush()
    assert recalculate_provider_quality_score(db_session, provider) == 81.25

    t1.completed_pickups = 1
    db_session.add(
        Feedback(
            allocation_id=alloc.id,
            author_id=provider.user_id,
            target_role="taker",
            punctuality_rating=5,
            communication_rating=5,
            quantity_matched=True,
        )
    )
    db_session.flush()
    good_r = recalculate_taker_reliability_score(db_session, t1)
    assert good_r > 75.0

    t1.avoidable_failures = 2
    assert recalculate_taker_reliability_score(db_session, t1) < good_r
