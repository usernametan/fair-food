"""Unit tests for the OR-Tools CP-SAT constrained allocation optimizer."""

from __future__ import annotations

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
