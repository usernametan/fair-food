"""Unit tests for hard eligibility checks, over-request capping, and min pickup sizing."""

from __future__ import annotations

from datetime import timedelta

from database import utcnow
from models import (
    BatchRequest,
    DietaryType,
    EngineConfig,
    FoodBatch,
    TakerProfile,
    TakerType,
    UrgencyLevel,
    User,
    UserRole,
)
from service.eligibility import evaluate_request_eligibility
from service.routing import RouteEstimate


def _make_fixtures():
    now = utcnow()
    config = EngineConfig(id=1, handover_buffer_minutes=10, min_pickup_base_meals=10)
    user = User(
        id=10,
        email="taker@example.com",
        password_hash="h",
        full_name="Taker",
        role=UserRole.taker,
        is_active=True,
    )
    taker = TakerProfile(
        id=20,
        user_id=10,
        organization_name="Hope NGO",
        taker_type=TakerType.ngo,
        latitude=12.975,
        longitude=77.605,
        service_radius_km=15.0,
        typical_beneficiaries=50,
        max_capacity_meals=60,
        accepted_categories=[],
        accepts_veg=True,
        accepts_non_veg=False,
        is_verified=True,
    )
    batch = FoodBatch(
        id=100,
        provider_id=1,
        title="Veg Pulav",
        category="cooked_meals",
        dietary_type=DietaryType.veg,
        total_quantity=80,
        remaining_quantity=80,
        prepared_at=now - timedelta(minutes=15),
        pickup_end=now + timedelta(hours=2),
        request_window_ends_at=now + timedelta(minutes=10),
        pickup_address="MG Road",
        latitude=12.976,
        longitude=77.606,
        safety_confirmed=True,
    )
    req = BatchRequest(
        id=500,
        batch_id=100,
        taker_id=20,
        requested_meals=40,
        urgency_level=UrgencyLevel.immediate,
        needed_by=now + timedelta(hours=1),
    )
    route = RouteEstimate(distance_km=3.4, eta_minutes=12.0, source="haversine")
    return now, config, user, taker, batch, req, route


def test_eligible_happy_path_and_min_pickup_formula() -> None:
    now, config, user, taker, batch, req, route = _make_fixtures()
    res = evaluate_request_eligibility(
        batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
    )
    assert res.eligible is True
    assert res.cap_meals == 40
    assert res.min_pickup_meals == 13  # min(10 + round(3.4), 60, 80, 40)


def test_safety_gate_disabled_rejected() -> None:
    now, config, user, taker, batch, req, route = _make_fixtures()
    batch.safety_confirmed = False
    res = evaluate_request_eligibility(
        batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
    )
    assert res.eligible is False
    assert "batch_safety_not_confirmed" in res.reasons


def test_inactive_or_unverified_taker_rejected() -> None:
    now, config, user, taker, batch, req, route = _make_fixtures()
    taker.is_verified = False
    res = evaluate_request_eligibility(
        batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
    )
    assert res.eligible is False and "taker_not_verified" in res.reasons

    taker.is_verified = True
    user.is_active = False
    res2 = evaluate_request_eligibility(
        batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
    )
    assert res2.eligible is False and "taker_account_inactive" in res2.reasons


def test_dietary_and_category_mismatch_rejected() -> None:
    now, config, user, taker, batch, req, route = _make_fixtures()
    batch.dietary_type = DietaryType.non_veg
    assert (
        "dietary_mismatch"
        in evaluate_request_eligibility(
            batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
        ).reasons
    )
    batch.dietary_type = DietaryType.mixed
    assert (
        "dietary_mismatch"
        in evaluate_request_eligibility(
            batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
        ).reasons
    )

    batch.dietary_type = DietaryType.veg
    taker.accepted_categories = ["bakery"]
    assert (
        "category_mismatch"
        in evaluate_request_eligibility(
            batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
        ).reasons
    )


def test_capacity_zero_rejected_and_oversized_request_capped() -> None:
    now, config, user, taker, batch, req, route = _make_fixtures()
    res_zero = evaluate_request_eligibility(
        batch, req, taker, user, currently_reserved_meals=60, config=config, now=now, route=route
    )
    assert res_zero.eligible is False and "taker_capacity_exhausted" in res_zero.reasons

    req.requested_meals = 100
    batch.remaining_quantity = 20
    res_capped = evaluate_request_eligibility(
        batch, req, taker, user, currently_reserved_meals=35, config=config, now=now, route=route
    )
    assert res_capped.eligible is True
    assert res_capped.cap_meals == 20

    batch.remaining_quantity = 8
    res_small = evaluate_request_eligibility(
        batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=route
    )
    assert res_small.eligible is True and res_small.min_pickup_meals == 8


def test_radius_and_eta_exceeded_rejected() -> None:
    now, config, user, taker, batch, req, _ = _make_fixtures()
    far_route = RouteEstimate(distance_km=18.5, eta_minutes=30.0, source="haversine")
    assert (
        "outside_service_radius"
        in evaluate_request_eligibility(
            batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=far_route
        ).reasons
    )

    batch.pickup_end = now + timedelta(minutes=25)
    slow_route = RouteEstimate(distance_km=5.0, eta_minutes=18.0, source="haversine")
    assert (
        "eta_exceeds_pickup_window"
        in evaluate_request_eligibility(
            batch, req, taker, user, currently_reserved_meals=0, config=config, now=now, route=slow_route
        ).reasons
    )

