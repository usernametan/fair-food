"""6-factor normalized priority scoring (0–100) for eligible requests."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from database import utcnow
from models import (
    BatchRequest,
    EngineConfig,
    FoodBatch,
    ProviderProfile,
    TakerProfile,
    UrgencyLevel,
)
from service.fairness import FairnessMetrics, clamp

DEFAULT_WEIGHTS = (0.25, 0.20, 0.20, 0.15, 0.10, 0.10)


@dataclass(frozen=True)
class ScoreBreakdown:
    urgency: float
    demand_match: float
    fairness: float
    travel_efficiency: float
    provider_quality: float
    taker_reliability: float
    weights: dict[str, float]
    priority_score: float
    fairness_share_gap: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "urgency": self.urgency,
            "demand_match": self.demand_match,
            "fairness": self.fairness,
            "travel_efficiency": self.travel_efficiency,
            "provider_quality": self.provider_quality,
            "taker_reliability": self.taker_reliability,
            "weights": dict(self.weights),
            "priority_score": self.priority_score,
            "fairness_share_gap": self.fairness_share_gap,
        }


def normalized_weights(config: EngineConfig) -> dict[str, float]:
    raw = [
        max(0.0, config.weight_urgency),
        max(0.0, config.weight_demand),
        max(0.0, config.weight_fairness),
        max(0.0, config.weight_travel),
        max(0.0, config.weight_quality),
        max(0.0, config.weight_reliability),
    ]
    total = sum(raw)
    norm = list(DEFAULT_WEIGHTS) if total <= 0.0 else [w / total for w in raw]
    return {
        "urgency": round(norm[0], 6),
        "demand": round(norm[1], 6),
        "fairness": round(norm[2], 6),
        "travel": round(norm[3], 6),
        "quality": round(norm[4], 6),
        "reliability": round(norm[5], 6),
    }


def score_urgency(request: BatchRequest, now: datetime) -> float:
    if request.urgency_level == UrgencyLevel.immediate:
        return 98.0

    minutes_left = (request.needed_by - now).total_seconds() / 60.0
    if minutes_left <= 30.0:
        return 95.0

    taper = 95.0 - ((minutes_left - 30.0) / 690.0) * 65.0
    base = clamp(taper, 30.0, 95.0)
    if request.urgency_level == UrgencyLevel.flexible:
        base = clamp(base - 15.0, 15.0, 80.0)
    return round(clamp(base, 0.0, 100.0), 2)


def score_demand_match(requested_meals: int, cap_meals: int, remaining_quantity: int) -> float:
    if remaining_quantity <= 0 or requested_meals <= 0:
        return 0.0

    ratio = requested_meals / float(remaining_quantity)
    if ratio <= 1.0:
        base = 50.0 + 50.0 * ratio
    else:
        excess = ratio - 1.0
        base = 100.0 - 30.0 * excess

    if requested_meals > 0 and cap_meals < requested_meals:
        cap_ratio = cap_meals / float(requested_meals)
        base *= 0.75 + 0.25 * cap_ratio

    return round(clamp(base, 0.0, 100.0), 2)


def score_travel_efficiency(
    eta_minutes: float,
    pickup_end: datetime,
    handover_buffer_minutes: int,
    now: datetime,
) -> float:
    available_minutes = max(
        1.0, (pickup_end - now).total_seconds() / 60.0 - handover_buffer_minutes
    )
    slack_ratio = clamp((available_minutes - max(0.0, eta_minutes)) / available_minutes, 0.0, 1.0)
    eta_component = clamp(100.0 - (max(0.0, eta_minutes) / 60.0) * 60.0, 0.0, 100.0)
    combined = 0.6 * eta_component + 0.4 * (slack_ratio * 100.0)
    return round(clamp(combined, 0.0, 100.0), 2)


def compute_priority_score(
    *,
    batch: FoodBatch,
    provider: ProviderProfile,
    request: BatchRequest,
    taker: TakerProfile,
    cap_meals: int,
    eta_minutes: float,
    fairness_metrics: FairnessMetrics | None,
    config: EngineConfig,
    now: datetime | None = None,
) -> ScoreBreakdown:
    current_time = now or utcnow()
    weights = normalized_weights(config)

    u_score = score_urgency(request, current_time)
    d_score = score_demand_match(request.requested_meals, cap_meals, batch.remaining_quantity)
    f_score = clamp(fairness_metrics.fairness_score if fairness_metrics else 50.0, 0.0, 100.0)
    f_gap = fairness_metrics.share_gap if fairness_metrics else 0.0
    t_score = score_travel_efficiency(
        eta_minutes=eta_minutes,
        pickup_end=batch.pickup_end,
        handover_buffer_minutes=config.handover_buffer_minutes,
        now=current_time,
    )
    q_score = round(clamp(provider.quality_score, 0.0, 100.0), 2)
    r_score = round(clamp(taker.reliability_score, 0.0, 100.0), 2)

    combined = (
        weights["urgency"] * u_score
        + weights["demand"] * d_score
        + weights["fairness"] * f_score
        + weights["travel"] * t_score
        + weights["quality"] * q_score
        + weights["reliability"] * r_score
    )
    priority = round(clamp(combined, 0.0, 100.0), 2)

    return ScoreBreakdown(
        urgency=u_score,
        demand_match=d_score,
        fairness=round(f_score, 2),
        travel_efficiency=t_score,
        provider_quality=q_score,
        taker_reliability=r_score,
        weights=weights,
        priority_score=priority,
        fairness_share_gap=round(f_gap, 4),
    )
