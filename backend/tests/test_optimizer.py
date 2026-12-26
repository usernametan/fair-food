"""Unit tests for the OR-Tools CP-SAT optimizer and batch allocation orchestrator."""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from database import utcnow
from models import (
    AllocationStatus,
    BatchRequest,
    BatchStatus,
    DietaryType,
    FoodBatch,
    ProviderProfile,
    ProviderType,
    RequestStatus,
    TakerProfile,
    TakerType,
    UrgencyLevel,
    User,
    UserRole,
)
from repo import engine_repo
from security import hash_password
from service.allocator import allocate_batch_requests, release_and_reallocate
from service.optimizer import OptimizerCandidate, solve_allocation


def test_optimizer_low_k_splits_and_high_k_chooses_single() -> None:
    candidates = [
        OptimizerCandidate(
            request_id=1,
            taker_id=101,
            cap_meals=80,
            min_pickup_meals=12,
            priority_score=78.0,
            fairness_score=65.0,
            distance_km=2.0,
        ),
        OptimizerCandidate(
            request_id=2,
            taker_id=102,
            cap_meals=80,
            min_pickup_meals=12,
            priority_score=76.0,
            fairness_score=70.0,
            distance_km=2.5,
        ),
    ]

    res_split = solve_allocation(
        candidates=candidates,
        remaining_quantity=100,
        split_penalty_k=2.0,
        logistics_weight_mu=0.5,
    )
    assert res_split.scenario == "multi"
    assert len(res_split.selections) == 2
    assert res_split.total_allocated_meals == 100

    res_single = solve_allocation(
        candidates=candidates,
        remaining_quantity=100,
        split_penalty_k=500.0,
        logistics_weight_mu=0.5,
    )
    assert res_single.scenario == "single"
    assert len(res_single.selections) == 1
    assert res_single.selections[0].allocated_meals == 80


def test_optimizer_exact_quantity_conservation_and_no_candidates() -> None:
    empty = solve_allocation(
        candidates=[], remaining_quantity=50, split_penalty_k=12.0, logistics_weight_mu=0.5
    )
    assert empty.scenario == "none" and empty.selections == [] and empty.total_allocated_meals == 0

    cands = [
        OptimizerCandidate(
            request_id=1,
            taker_id=1,
            cap_meals=35,
            min_pickup_meals=10,
            priority_score=82.0,
            fairness_score=60.0,
            distance_km=1.5,
        ),
        OptimizerCandidate(
            request_id=2,
            taker_id=2,
            cap_meals=40,
            min_pickup_meals=10,
            priority_score=80.0,
            fairness_score=60.0,
            distance_km=1.5,
        ),
    ]
    res = solve_allocation(
        candidates=cands, remaining_quantity=50, split_penalty_k=1.0, logistics_weight_mu=0.5
    )
    assert res.total_allocated_meals <= 50
    assert sum(s.allocated_meals for s in res.selections) == res.total_allocated_meals
    for sel in res.selections:
        assert sel.allocated_meals >= 10


def test_optimizer_favors_underserved_fairness_debt_on_tie() -> None:
    cands = [
        OptimizerCandidate(
            request_id=1,
            taker_id=10,
            cap_meals=50,
            min_pickup_meals=10,
            priority_score=75.0,
            fairness_score=40.0,
            distance_km=2.0,
        ),
        OptimizerCandidate(
            request_id=2,
            taker_id=20,
            cap_meals=50,
            min_pickup_meals=10,
            priority_score=75.0,
            fairness_score=95.0,
            distance_km=2.0,
        ),
    ]
    res = solve_allocation(
        candidates=cands,
        remaining_quantity=50,
        split_penalty_k=200.0,
        logistics_weight_mu=0.5,
    )
    assert res.scenario == "single"
    assert len(res.selections) == 1
    assert res.selections[0].taker_id == 20


def _seed_allocator_actors(db_session: Session):
    p_u = User(
        email="p_alloc@example.com",
        password_hash=hash_password("Pass1234!"),
        full_name="P",
        role=UserRole.provider,
    )
    t1_u = User(
        email="t1_alloc@example.com",
        password_hash=hash_password("Pass1234!"),
        full_name="T1",
        role=UserRole.taker,
    )
    t2_u = User(
        email="t2_alloc@example.com",
        password_hash=hash_password("Pass1234!"),
        full_name="T2",
        role=UserRole.taker,
    )
    db_session.add_all([p_u, t1_u, t2_u])
    db_session.flush()

    prov = ProviderProfile(
        user_id=p_u.id,
        organization_name="Hotel A",
        provider_type=ProviderType.hotel,
        latitude=12.975,
        longitude=77.605,
    )
    t1 = TakerProfile(
        user_id=t1_u.id,
        organization_name="NGO Alpha",
        taker_type=TakerType.ngo,
        latitude=12.976,
        longitude=77.606,
        max_capacity_meals=60,
    )
    t2 = TakerProfile(
        user_id=t2_u.id,
        organization_name="NGO Beta",
        taker_type=TakerType.shelter,
        latitude=12.978,
        longitude=77.608,
        max_capacity_meals=60,
    )
    db_session.add_all([prov, t1, t2])
    db_session.commit()
    return prov, t1, t2


def test_allocator_unallocated_and_single_allocation(db_session: Session) -> None:
    now = utcnow()
    config = engine_repo.get_or_create_engine_config(db_session)
    config.split_penalty_k = 100.0
    db_session.commit()

    prov, t1, t2 = _seed_allocator_actors(db_session)

    empty_batch = FoodBatch(
        provider_id=prov.id,
        title="Empty Window Batch",
        dietary_type=DietaryType.veg,
        total_quantity=30,
        remaining_quantity=30,
        prepared_at=now - timedelta(minutes=20),
        pickup_end=now + timedelta(hours=2),
        request_window_ends_at=now - timedelta(minutes=1),
        pickup_address="Road 1",
        latitude=12.975,
        longitude=77.605,
        safety_confirmed=True,
    )
    db_session.add(empty_batch)
    db_session.commit()

    none_allocs = allocate_batch_requests(db_session, empty_batch.id, now=now)
    assert none_allocs == []
    db_session.refresh(empty_batch)
    assert empty_batch.status == BatchStatus.unallocated and empty_batch.remaining_quantity == 30

    batch2 = FoodBatch(
        provider_id=prov.id,
        title="Allocated Batch",
        dietary_type=DietaryType.veg,
        total_quantity=50,
        remaining_quantity=50,
        prepared_at=now - timedelta(minutes=15),
        pickup_end=now + timedelta(hours=2),
        request_window_ends_at=now - timedelta(seconds=10),
        pickup_address="Road 2",
        latitude=12.975,
        longitude=77.605,
        safety_confirmed=True,
    )
    db_session.add(batch2)
    db_session.flush()

    req1 = BatchRequest(
        batch_id=batch2.id,
        taker_id=t1.id,
        requested_meals=50,
        urgency_level=UrgencyLevel.immediate,
        needed_by=now + timedelta(minutes=30),
    )
    req2 = BatchRequest(
        batch_id=batch2.id,
        taker_id=t2.id,
        requested_meals=50,
        urgency_level=UrgencyLevel.soon,
        needed_by=now + timedelta(hours=1),
    )
    db_session.add_all([req1, req2])
    db_session.commit()

    allocs = allocate_batch_requests(db_session, batch2.id, now=now)
    assert len(allocs) == 1
    assert allocs[0].taker_id == t1.id
    assert allocs[0].allocated_meals == 50
    assert len(allocs[0].pickup_code) == 4
    db_session.refresh(batch2)
    db_session.refresh(req1)
    db_session.refresh(req2)
    assert batch2.status == BatchStatus.allocated and batch2.remaining_quantity == 0
    assert req1.status == RequestStatus.allocated and req2.status == RequestStatus.not_selected
    audit_actions = {row.action for row in engine_repo.list_audit_logs(db_session)}
    assert "batch.unallocated" in audit_actions and "batch.allocated" in audit_actions


def test_release_and_rollover_decline_expiry_and_paused(db_session: Session) -> None:
    now = utcnow()
    config = engine_repo.get_or_create_engine_config(db_session)
    config.split_penalty_k = 100.0
    db_session.commit()

    prov, t1, t2 = _seed_allocator_actors(db_session)
    batch = FoodBatch(
        provider_id=prov.id,
        title="Rollover Batch",
        dietary_type=DietaryType.veg,
        total_quantity=50,
        remaining_quantity=50,
        prepared_at=now - timedelta(minutes=15),
        pickup_end=now + timedelta(hours=2),
        request_window_ends_at=now - timedelta(seconds=10),
        pickup_address="Road 2",
        latitude=12.975,
        longitude=77.605,
        safety_confirmed=True,
    )
    db_session.add(batch)
    db_session.flush()

    req1 = BatchRequest(
        batch_id=batch.id,
        taker_id=t1.id,
        requested_meals=50,
        urgency_level=UrgencyLevel.immediate,
        needed_by=now + timedelta(minutes=30),
    )
    req2 = BatchRequest(
        batch_id=batch.id,
        taker_id=t2.id,
        requested_meals=50,
        urgency_level=UrgencyLevel.soon,
        needed_by=now + timedelta(hours=1),
    )
    db_session.add_all([req1, req2])
    db_session.commit()

    allocs = allocate_batch_requests(db_session, batch.id, now=now)
    assert len(allocs) == 1 and allocs[0].taker_id == t1.id

    # Voluntary decline does NOT penalize t1 and rolls over to t2
    t1_rel_before = t1.reliability_score
    rolled = release_and_reallocate(
        db_session,
        allocs[0].id,
        new_status=AllocationStatus.declined,
        reason="Vehicle unavailable",
        avoidable_failure=False,
        now=now + timedelta(minutes=2),
    )
    assert len(rolled) == 1 and rolled[0].taker_id == t2.id and rolled[0].allocated_meals == 50
    db_session.refresh(t1)
    assert t1.avoidable_failures == 0 and t1.reliability_score == t1_rel_before
    db_session.refresh(batch)
    db_session.refresh(req2)
    assert batch.remaining_quantity == 0 and batch.status == BatchStatus.allocated
    assert req2.status == RequestStatus.allocated

    # Avoidable expiry on t2 penalizes t2 and leaves batch unallocated (t1 is blocked)
    t2_rel_before = t2.reliability_score
    rolled_after_expiry = release_and_reallocate(
        db_session,
        rolled[0].id,
        new_status=AllocationStatus.expired,
        reason="Confirmation TTL expired",
        avoidable_failure=True,
        now=now + timedelta(minutes=8),
    )
    assert rolled_after_expiry == []
    db_session.refresh(t2)
    db_session.refresh(batch)
    assert t2.avoidable_failures == 1 and t2.reliability_score < t2_rel_before
    assert batch.remaining_quantity == 50 and batch.status == BatchStatus.unallocated

    # Release on paused batch does not auto-reallocate
    batch_paused = FoodBatch(
        provider_id=prov.id,
        title="Paused Rollover Batch",
        dietary_type=DietaryType.veg,
        total_quantity=40,
        remaining_quantity=40,
        prepared_at=now - timedelta(minutes=10),
        pickup_end=now + timedelta(hours=2),
        request_window_ends_at=now - timedelta(seconds=10),
        pickup_address="Road 3",
        latitude=12.975,
        longitude=77.605,
        safety_confirmed=True,
        auto_allocate_paused=False,
    )
    db_session.add(batch_paused)
    db_session.flush()
    db_session.add_all(
        [
            BatchRequest(
                batch_id=batch_paused.id,
                taker_id=t1.id,
                requested_meals=40,
                urgency_level=UrgencyLevel.immediate,
                needed_by=now + timedelta(minutes=30),
            ),
            BatchRequest(
                batch_id=batch_paused.id,
                taker_id=t2.id,
                requested_meals=40,
                urgency_level=UrgencyLevel.soon,
                needed_by=now + timedelta(hours=1),
            ),
        ]
    )
    db_session.commit()

    p_allocs = allocate_batch_requests(db_session, batch_paused.id, now=now)
    batch_paused.auto_allocate_paused = True
    db_session.commit()
    p_rolled = release_and_reallocate(
        db_session,
        p_allocs[0].id,
        new_status=AllocationStatus.declined,
        reason="Cannot collect",
        avoidable_failure=False,
        now=now + timedelta(minutes=1),
    )
    assert p_rolled == []
    db_session.refresh(batch_paused)
    assert batch_paused.remaining_quantity == 40 and batch_paused.status == BatchStatus.unallocated
