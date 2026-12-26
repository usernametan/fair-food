"""Hard eligibility filter checks (safety, verification, diet, capacity, radius, ETA)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from database import utcnow
from models import BatchRequest, DietaryType, EngineConfig, FoodBatch, TakerProfile, User
from service.routing import RouteEstimate, estimate_route


@dataclass(frozen=True)
class EligibilityResult:
    eligible: bool
    reasons: list[str]
    cap_meals: int
    min_pickup_meals: int
    distance_km: float
    eta_minutes: float
    remaining_taker_capacity: int


def is_dietarily_compatible(dietary_type: DietaryType, taker: TakerProfile) -> bool:
    if dietary_type == DietaryType.veg:
        return bool(taker.accepts_veg)
    if dietary_type == DietaryType.non_veg:
        return bool(taker.accepts_non_veg)
    return bool(taker.accepts_veg and taker.accepts_non_veg)


def is_category_compatible(batch_category: str, taker: TakerProfile) -> bool:
    accepted = taker.accepted_categories or []
    if not accepted:
        return True
    normalized = {str(c).strip().lower() for c in accepted if str(c).strip()}
    if not normalized:
        return True
    return batch_category.strip().lower() in normalized


def check_batch_compatibility_for_taker(
    batch: FoodBatch,
    taker: TakerProfile,
    taker_user: User,
    *,
    currently_reserved_meals: int,
    config: EngineConfig,
    now: datetime | None = None,
    route: RouteEstimate | None = None,
) -> tuple[bool, list[str], RouteEstimate, int]:
    """Shared hard-eligibility checks for feed visibility and request filtering."""
    current_time = now or utcnow()
    reasons: list[str] = []

    est = route or estimate_route(
        taker.latitude,
        taker.longitude,
        batch.latitude,
        batch.longitude,
    )

    if not batch.safety_confirmed:
        reasons.append("batch_safety_not_confirmed")
    if batch.remaining_quantity <= 0:
        reasons.append("batch_no_remaining_quantity")

    if not taker_user.is_active:
        reasons.append("taker_account_inactive")
    if not taker.is_verified:
        reasons.append("taker_not_verified")

    if not is_dietarily_compatible(batch.dietary_type, taker):
        reasons.append("dietary_mismatch")
    if not is_category_compatible(batch.category, taker):
        reasons.append("category_mismatch")

    remaining_capacity = taker.max_capacity_meals - max(0, currently_reserved_meals)
    if remaining_capacity <= 0:
        reasons.append("taker_capacity_exhausted")

    if est.distance_km > taker.service_radius_km:
        reasons.append("outside_service_radius")

    minutes_until_pickup_end = (batch.pickup_end - current_time).total_seconds() / 60.0
    available_travel_minutes = minutes_until_pickup_end - config.handover_buffer_minutes
    if available_travel_minutes <= 0 or est.eta_minutes > available_travel_minutes:
        reasons.append("eta_exceeds_pickup_window")

    return (len(reasons) == 0), reasons, est, max(0, remaining_capacity)


def evaluate_request_eligibility(
    batch: FoodBatch,
    request: BatchRequest,
    taker: TakerProfile,
    taker_user: User,
    *,
    currently_reserved_meals: int,
    config: EngineConfig,
    now: datetime | None = None,
    route: RouteEstimate | None = None,
) -> EligibilityResult:
    """Evaluate all hard gates, cap oversized requests, and compute distance-scaled min pickup."""
    compatible, reasons, est, remaining_capacity = check_batch_compatibility_for_taker(
        batch=batch,
        taker=taker,
        taker_user=taker_user,
        currently_reserved_meals=currently_reserved_meals,
        config=config,
        now=now,
        route=route,
    )

    if request.requested_meals <= 0:
        reasons.append("invalid_requested_meals")
        compatible = False

    if not compatible:
        return EligibilityResult(
            eligible=False,
            reasons=reasons,
            cap_meals=0,
            min_pickup_meals=0,
            distance_km=est.distance_km,
            eta_minutes=est.eta_minutes,
            remaining_taker_capacity=remaining_capacity,
        )

    # Cap oversized requests instead of rejecting them
    cap_meals = min(request.requested_meals, remaining_capacity, batch.remaining_quantity)
    if cap_meals <= 0:
        return EligibilityResult(
            eligible=False,
            reasons=["zero_effective_cap"],
            cap_meals=0,
            min_pickup_meals=0,
            distance_km=est.distance_km,
            eta_minutes=est.eta_minutes,
            remaining_taker_capacity=remaining_capacity,
        )

    # Minimum pickup = min(min_pickup_base_meals + rounded distance in km, taker capacity, remaining meals)
    # bounded by cap_meals so m_i <= cap_i is always feasible for CP-SAT.
    min_pickup_meals = min(
        config.min_pickup_base_meals + round(est.distance_km),
        remaining_capacity,
        batch.remaining_quantity,
        cap_meals,
    )
    min_pickup_meals = max(1, min_pickup_meals)

    return EligibilityResult(
        eligible=True,
        reasons=[],
        cap_meals=cap_meals,
        min_pickup_meals=min_pickup_meals,
        distance_km=est.distance_km,
        eta_minutes=est.eta_minutes,
        remaining_taker_capacity=remaining_capacity,
    )

