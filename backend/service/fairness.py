"""Rolling decayed fairness ledger & Bayesian quality/reliability rating updates."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy.orm import Session

from database import utcnow
from models import EngineConfig, FairnessLedger, ProviderProfile, TakerProfile
from repo import engine_repo

NEUTRAL_PRIOR_SCORE = 75.0
BAYESIAN_PRIOR_STRENGTH = 3.0


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


@dataclass(frozen=True)
class FairnessMetrics:
    taker_id: int
    decayed_received: float
    expected_share: float
    actual_share: float
    share_gap: float
    fairness_score: float


def get_or_create_ledger_entry(
    db: Session,
    taker_id: int,
    period_date: date | None = None,
) -> FairnessLedger:
    day = period_date or utcnow().date()
    entry = engine_repo.get_fairness_entry(db, taker_id, day)
    if entry is None:
        entry = engine_repo.create_fairness_entry(
            db,
            FairnessLedger(
                taker_id=taker_id,
                period_date=day,
                meals_requested=0,
                meals_offered=0,
                meals_confirmed=0,
                meals_received=0,
                meals_distributed=0,
            ),
        )
    return entry


def record_fairness_delta(
    db: Session,
    taker_id: int,
    *,
    meals_requested: int = 0,
    meals_offered: int = 0,
    meals_confirmed: int = 0,
    meals_received: int = 0,
    meals_distributed: int = 0,
    period_date: date | None = None,
) -> FairnessLedger:
    entry = get_or_create_ledger_entry(db, taker_id, period_date=period_date)
    entry.meals_requested = max(0, entry.meals_requested + meals_requested)
    entry.meals_offered = max(0, entry.meals_offered + meals_offered)
    entry.meals_confirmed = max(0, entry.meals_confirmed + meals_confirmed)
    entry.meals_received = max(0, entry.meals_received + meals_received)
    entry.meals_distributed = max(0, entry.meals_distributed + meals_distributed)
    db.flush()
    return entry


def compute_decayed_fairness_scores(
    db: Session,
    takers: list[TakerProfile],
    config: EngineConfig,
    *,
    as_of_date: date | None = None,
) -> dict[int, FairnessMetrics]:
    """Compute exponentially decayed rolling fairness scores over fairness_window_days."""
    if not takers:
        return {}

    today = as_of_date or utcnow().date()
    window_days = max(1, config.fairness_window_days)
    half_life = max(0.1, config.fairness_decay_half_life_days)
    cutoff_date = today - timedelta(days=window_days - 1)

    taker_ids = [t.id for t in takers]
    rows = engine_repo.list_fairness_entries_in_window(db, taker_ids, cutoff_date, today)

    decayed_by_taker: dict[int, float] = {tid: 0.0 for tid in taker_ids}
    for row in rows:
        age_days = max(0, (today - row.period_date).days)
        decay_factor = 0.5 ** (age_days / half_life)
        decayed_by_taker[row.taker_id] += row.meals_received * decay_factor

    total_decayed_received = sum(decayed_by_taker.values())
    total_beneficiaries = sum(max(1, t.typical_beneficiaries) for t in takers)

    results: dict[int, FairnessMetrics] = {}
    for taker in takers:
        expected_share = max(1, taker.typical_beneficiaries) / float(total_beneficiaries)
        decayed_val = decayed_by_taker.get(taker.id, 0.0)
        if total_decayed_received <= 0.0:
            actual_share = 0.0
            share_gap = 0.0
            score = 50.0
        else:
            actual_share = decayed_val / total_decayed_received
            share_gap = expected_share - actual_share
            score = clamp(50.0 + 140.0 * share_gap, 0.0, 100.0)

        results[taker.id] = FairnessMetrics(
            taker_id=taker.id,
            decayed_received=round(decayed_val, 3),
            expected_share=round(expected_share, 4),
            actual_share=round(actual_share, 4),
            share_gap=round(share_gap, 4),
            fairness_score=round(score, 2),
        )

    return results


def recalculate_provider_quality_score(db: Session, provider: ProviderProfile) -> float:
    """Bayesian-smoothed provider quality score (neutral prior 75.0, prior strength 3.0)."""
    feedbacks = engine_repo.list_provider_feedbacks(db, provider.id)

    observed_scores: list[float] = []
    for fb in feedbacks:
        ratings = [
            r
            for r in (
                fb.freshness_rating,
                fb.quality_rating,
                fb.packaging_rating,
                fb.accuracy_rating,
            )
            if r is not None
        ]
        if ratings:
            avg_stars = sum(ratings) / len(ratings)
            observed_scores.append((avg_stars / 5.0) * 100.0)

    count = len(observed_scores)
    if count == 0:
        smoothed = NEUTRAL_PRIOR_SCORE
    else:
        smoothed = (
            BAYESIAN_PRIOR_STRENGTH * NEUTRAL_PRIOR_SCORE + sum(observed_scores)
        ) / (BAYESIAN_PRIOR_STRENGTH + count)

    provider.rating_count = count
    provider.quality_score = round(clamp(smoothed, 0.0, 100.0), 2)
    db.flush()
    return provider.quality_score


def recalculate_taker_reliability_score(db: Session, taker: TakerProfile) -> float:
    """Bayesian-smoothed taker reliability score (neutral prior 75.0, prior strength 3.0)."""
    feedbacks = engine_repo.list_taker_feedbacks(db, taker.id)

    feedback_scores: list[float] = []
    for fb in feedbacks:
        ratings = [r for r in (fb.punctuality_rating, fb.communication_rating) if r is not None]
        if ratings:
            avg_stars = sum(ratings) / len(ratings)
            score = (avg_stars / 5.0) * 100.0
            if fb.quantity_matched is False:
                score = max(0.0, score - 10.0)
            feedback_scores.append(score)

    completed = max(0, taker.completed_pickups)
    avoidable = max(0, taker.avoidable_failures)

    total_weight = completed + avoidable + len(feedback_scores)
    if total_weight == 0:
        smoothed = NEUTRAL_PRIOR_SCORE
    else:
        total_points = (completed * 100.0) + sum(feedback_scores)
        smoothed = (
            BAYESIAN_PRIOR_STRENGTH * NEUTRAL_PRIOR_SCORE + total_points
        ) / (BAYESIAN_PRIOR_STRENGTH + total_weight)

    taker.reliability_score = round(clamp(smoothed, 0.0, 100.0), 2)
    db.flush()
    return taker.reliability_score
