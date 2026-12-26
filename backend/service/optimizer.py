"""Google OR-Tools CP-SAT constrained optimizer for single vs. multi-taker splits."""

from __future__ import annotations

from dataclasses import dataclass

from ortools.sat.python import cp_model

OBJ_SCALE = 10_000
BUCKET_FRACTIONS = (0.40, 0.35, 0.25)
BUCKET_MULTIPLIERS = (1.30, 1.00, 0.70)


@dataclass(frozen=True)
class OptimizerCandidate:
    request_id: int
    taker_id: int
    cap_meals: int
    min_pickup_meals: int
    priority_score: float
    fairness_score: float
    distance_km: float  # LogisticsCost_i = distance_km


@dataclass(frozen=True)
class SelectedAllocation:
    request_id: int
    taker_id: int
    allocated_meals: int
    priority_score: float
    distance_km: float


@dataclass(frozen=True)
class OptimizationResult:
    scenario: str  # "single", "multi", or "none"
    selections: list[SelectedAllocation]
    net_objective: float
    single_objective: float | None
    multi_objective: float | None
    total_allocated_meals: int


def _bucket_capacities(cap_meals: int) -> tuple[int, int, int]:
    if cap_meals <= 0:
        return (0, 0, 0)
    b1 = min(max(1, round(BUCKET_FRACTIONS[0] * cap_meals)), cap_meals)
    rem_after_1 = cap_meals - b1
    b2 = min(round(BUCKET_FRACTIONS[1] * cap_meals), rem_after_1)
    b3 = max(0, cap_meals - b1 - b2)
    return (b1, b2, b3)


def _fairness_debt_boost(fairness_score: float) -> float:
    debt = max(0.0, (fairness_score - 50.0) / 50.0)
    return 1.0 + 0.25 * debt


def _solve_scenario(
    *,
    candidates: list[OptimizerCandidate],
    remaining_quantity: int,
    split_penalty_k: float,
    logistics_weight_mu: float,
    max_recipients: int | None,
) -> tuple[list[SelectedAllocation], int] | None:
    if not candidates or remaining_quantity <= 0:
        return None

    model = cp_model.CpModel()
    x_vars: list[cp_model.IntVar] = []
    y_vars: list[cp_model.IntVar] = []
    objective_terms: list[cp_model.LinearExpr] = []

    for idx, cand in enumerate(candidates):
        cap = min(cand.cap_meals, remaining_quantity)
        min_pickup = min(max(1, cand.min_pickup_meals), cap)
        b1_cap, b2_cap, b3_cap = _bucket_capacities(cap)

        y = model.NewBoolVar(f"y_{idx}")
        b1 = model.NewIntVar(0, b1_cap, f"b1_{idx}")
        b2 = model.NewIntVar(0, b2_cap, f"b2_{idx}")
        b3 = model.NewIntVar(0, b3_cap, f"b3_{idx}")
        x = model.NewIntVar(0, cap, f"x_{idx}")

        model.Add(x == b1 + b2 + b3)
        model.Add(x <= cap * y)
        model.Add(x >= min_pickup * y)

        boost = _fairness_debt_boost(cand.fairness_score)
        unit_value = (cand.priority_score * boost) / float(remaining_quantity)

        c1 = int(round(unit_value * BUCKET_MULTIPLIERS[0] * OBJ_SCALE))
        c2 = int(round(unit_value * BUCKET_MULTIPLIERS[1] * OBJ_SCALE))
        c3 = int(round(unit_value * BUCKET_MULTIPLIERS[2] * OBJ_SCALE))

        pickup_penalty = int(
            round((logistics_weight_mu * cand.distance_km + split_penalty_k) * OBJ_SCALE)
        )

        objective_terms.append(c1 * b1 + c2 * b2 + c3 * b3 - pickup_penalty * y)
        x_vars.append(x)
        y_vars.append(y)

    model.Add(sum(x_vars) <= remaining_quantity)
    model.Add(sum(y_vars) >= 1)
    if max_recipients is not None:
        model.Add(sum(y_vars) <= max_recipients)

    model.Maximize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5.0
    solver.parameters.num_search_workers = 1

    status = solver.Solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None

    selections: list[SelectedAllocation] = []
    for idx, cand in enumerate(candidates):
        if solver.Value(y_vars[idx]) == 1:
            meals = int(solver.Value(x_vars[idx]))
            if meals > 0:
                selections.append(
                    SelectedAllocation(
                        request_id=cand.request_id,
                        taker_id=cand.taker_id,
                        allocated_meals=meals,
                        priority_score=cand.priority_score,
                        distance_km=cand.distance_km,
                    )
                )

    return selections, int(round(solver.ObjectiveValue()))


def solve_allocation(
    *,
    candidates: list[OptimizerCandidate],
    remaining_quantity: int,
    split_penalty_k: float,
    logistics_weight_mu: float,
) -> OptimizationResult:
    """Compare Scenario A (single taker) vs Scenario B (multi-taker split) via CP-SAT."""
    valid_candidates = [c for c in candidates if c.cap_meals > 0 and remaining_quantity > 0]
    if not valid_candidates or remaining_quantity <= 0:
        return OptimizationResult(
            scenario="none",
            selections=[],
            net_objective=0.0,
            single_objective=None,
            multi_objective=None,
            total_allocated_meals=0,
        )

    single_res = _solve_scenario(
        candidates=valid_candidates,
        remaining_quantity=remaining_quantity,
        split_penalty_k=split_penalty_k,
        logistics_weight_mu=logistics_weight_mu,
        max_recipients=1,
    )

    multi_res = None
    if len(valid_candidates) > 1:
        multi_res = _solve_scenario(
            candidates=valid_candidates,
            remaining_quantity=remaining_quantity,
            split_penalty_k=split_penalty_k,
            logistics_weight_mu=logistics_weight_mu,
            max_recipients=None,
        )

    if single_res is None and multi_res is None:
        return OptimizationResult(
            scenario="none",
            selections=[],
            net_objective=0.0,
            single_objective=None,
            multi_objective=None,
            total_allocated_meals=0,
        )

    single_obj = single_res[1] / OBJ_SCALE if single_res is not None else None
    multi_obj = multi_res[1] / OBJ_SCALE if multi_res is not None else None

    if multi_res is not None and (single_res is None or multi_res[1] > single_res[1]):
        chosen_selections = multi_res[0]
        chosen_scenario = "multi" if len(chosen_selections) > 1 else "single"
        chosen_obj = multi_res[1] / OBJ_SCALE
    else:
        assert single_res is not None
        chosen_selections = single_res[0]
        chosen_scenario = "single"
        chosen_obj = single_res[1] / OBJ_SCALE

    total_meals = sum(s.allocated_meals for s in chosen_selections)
    if total_meals > remaining_quantity:
        raise RuntimeError(
            f"Optimizer violated conservation invariant: {total_meals} > {remaining_quantity}"
        )

    return OptimizationResult(
        scenario=chosen_scenario,
        selections=chosen_selections,
        net_objective=round(chosen_obj, 4),
        single_objective=round(single_obj, 4) if single_obj is not None else None,
        multi_objective=round(multi_obj, 4) if multi_obj is not None else None,
        total_allocated_meals=total_meals,
    )
