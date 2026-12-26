"""Allocation engine orchestrator: eligibility -> scoring -> CP-SAT, audit, and conservation."""

from __future__ import annotations

from datetime import datetime, timedelta
import secrets
from typing import Any

from sqlalchemy.orm import Session

from database import utcnow
from models import (
    Allocation,
    AllocationStatus,
    AuditLog,
    BatchRequest,
    BatchStatus,
    FoodBatch,
    RequestStatus,
    TakerProfile,
    User,
)
from repo import allocation_repo, batch_repo, engine_repo, user_repo
from service.eligibility import evaluate_request_eligibility
from service.fairness import (
    compute_decayed_fairness_scores,
    recalculate_taker_reliability_score,
    record_fairness_delta,
)
from service.notifications import create_notification
from service.optimizer import OptimizerCandidate, solve_allocation
from service.realtime import realtime_hub
from service.scoring import compute_priority_score


def generate_pickup_code() -> str:
    return f"{secrets.randbelow(9000) + 1000}"


def log_audit(
    db: Session,
    *,
    action: str,
    target_type: str,
    target_id: int | None = None,
    actor: User | None = None,
    reason: str | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    return engine_repo.create_audit_log(
        db,
        AuditLog(
            actor_id=actor.id if actor is not None else None,
            actor_email=actor.email if actor is not None else "system",
            action=action,
            target_type=target_type,
            target_id=target_id,
            reason=reason,
            details_json=details,
        ),
    )


def sync_batch_quantity_and_status(
    db: Session,
    batch: FoodBatch,
    *,
    allow_unallocated: bool = False,
) -> BatchStatus:
    """Recompute remaining_quantity and BatchStatus strictly from active allocations."""
    db.flush()
    active_allocations = allocation_repo.list_allocations_for_batch(
        db, batch.id, active_only=True
    )

    active_total = sum(a.allocated_meals for a in active_allocations)
    if active_total > batch.total_quantity:
        raise ValueError(
            f"Over-allocation invariant violated on batch {batch.id}: "
            f"{active_total} > {batch.total_quantity}"
        )

    batch.remaining_quantity = batch.total_quantity - active_total

    if batch.status in (BatchStatus.cancelled, BatchStatus.expired):
        return batch.status

    if not active_allocations:
        if allow_unallocated or batch.status != BatchStatus.open:
            batch.status = BatchStatus.unallocated
        return batch.status

    all_collected = all(a.status == AllocationStatus.collected for a in active_allocations)
    if all_collected and batch.remaining_quantity == 0:
        batch.status = BatchStatus.completed
    elif batch.remaining_quantity == 0:
        batch.status = BatchStatus.allocated
    else:
        batch.status = BatchStatus.partially_allocated
    return batch.status


def allocate_batch_requests(
    db: Session,
    batch_id: int,
    *,
    exclude_taker_ids: set[int] | None = None,
    actor: User | None = None,
    reason: str = "Automatic window close allocation",
    now: datetime | None = None,
    commit: bool = True,
) -> list[Allocation]:
    """Run hard eligibility filter -> 6-factor scoring -> OR-Tools CP-SAT optimizer on a batch."""
    current_time = now or utcnow()
    excluded = set(exclude_taker_ids or set())

    batch = batch_repo.get_batch_by_id(db, batch_id, for_update=True)
    if batch is None:
        return []

    if batch.status in (BatchStatus.cancelled, BatchStatus.expired, BatchStatus.completed):
        return []

    config = engine_repo.get_or_create_engine_config(db)

    active_allocated = allocation_repo.sum_active_allocated_meals(db, batch.id)
    batch.remaining_quantity = max(0, batch.total_quantity - active_allocated)

    pending_requests = batch_repo.list_requests_for_batch(
        db, batch.id, status=RequestStatus.pending
    )

    if not batch.safety_confirmed or batch.remaining_quantity <= 0 or not pending_requests:
        for req in pending_requests:
            req.status = RequestStatus.not_selected
        sync_batch_quantity_and_status(db, batch, allow_unallocated=True)
        log_audit(
            db,
            action="batch.unallocated",
            target_type="food_batch",
            target_id=batch.id,
            actor=actor,
            reason=reason,
            details={
                "remaining_quantity": batch.remaining_quantity,
                "safety_confirmed": batch.safety_confirmed,
                "pending_requests": len(pending_requests),
            },
        )
        if commit:
            db.commit()
        realtime_hub.publish_sync(
            "batch.allocated", {"batch_id": batch.id, "status": batch.status.value}
        )
        return []

    excluded |= allocation_repo.list_active_taker_ids_for_batch(db, batch.id)

    # Step 1: Hard eligibility filter
    eligible_entries: list[tuple[BatchRequest, TakerProfile, Any]] = []
    ineligible_reasons: dict[int, list[str]] = {}

    for req in pending_requests:
        if req.taker_id in excluded:
            ineligible_reasons[req.id] = ["excluded_taker"]
            continue
        taker = user_repo.get_taker_by_id(db, req.taker_id)
        if taker is None:
            ineligible_reasons[req.id] = ["taker_not_found"]
            continue
        taker_user = user_repo.get_user_by_id(db, taker.user_id)
        if taker_user is None:
            ineligible_reasons[req.id] = ["user_not_found"]
            continue

        reserved = allocation_repo.sum_taker_reserved_meals(db, taker.id)
        elig = evaluate_request_eligibility(
            batch=batch,
            request=req,
            taker=taker,
            taker_user=taker_user,
            currently_reserved_meals=reserved,
            config=config,
            now=current_time,
        )
        if elig.eligible:
            eligible_entries.append((req, taker, elig))
        else:
            ineligible_reasons[req.id] = elig.reasons

    if not eligible_entries:
        for req in pending_requests:
            req.status = RequestStatus.not_selected
            taker = user_repo.get_taker_by_id(db, req.taker_id)
            if taker is not None:
                create_notification(
                    db,
                    user_id=taker.user_id,
                    title="Request Not Selected",
                    body=f"Your request for '{batch.title}' could not be matched.",
                    notif_type="request_not_selected",
                )
        sync_batch_quantity_and_status(db, batch, allow_unallocated=True)
        log_audit(
            db,
            action="batch.unallocated",
            target_type="food_batch",
            target_id=batch.id,
            actor=actor,
            reason=reason,
            details={"ineligible_reasons": ineligible_reasons},
        )
        if commit:
            db.commit()
        realtime_hub.publish_sync(
            "batch.allocated", {"batch_id": batch.id, "status": batch.status.value}
        )
        return []

    # Step 2: 6-factor scoring with rolling decayed fairness
    all_eligible_takers = [taker for _, taker, _ in eligible_entries]
    fairness_map = compute_decayed_fairness_scores(
        db, all_eligible_takers, config, as_of_date=current_time.date()
    )

    provider = user_repo.get_provider_by_id(db, batch.provider_id)
    assert provider is not None
    scored_by_request: dict[int, tuple[BatchRequest, TakerProfile, Any, Any]] = {}
    optimizer_candidates: list[OptimizerCandidate] = []

    for req, taker, elig in eligible_entries:
        f_metrics = fairness_map.get(taker.id)
        breakdown = compute_priority_score(
            batch=batch,
            provider=provider,
            request=req,
            taker=taker,
            cap_meals=elig.cap_meals,
            eta_minutes=elig.eta_minutes,
            fairness_metrics=f_metrics,
            config=config,
            now=current_time,
        )
        scored_by_request[req.id] = (req, taker, elig, breakdown)
        optimizer_candidates.append(
            OptimizerCandidate(
                request_id=req.id,
                taker_id=taker.id,
                cap_meals=elig.cap_meals,
                min_pickup_meals=elig.min_pickup_meals,
                priority_score=breakdown.priority_score,
                fairness_score=breakdown.fairness,
                distance_km=elig.distance_km,
            )
        )

    # Step 3: OR-Tools CP-SAT optimization (Single vs Multi-Taker)
    opt_result = solve_allocation(
        candidates=optimizer_candidates,
        remaining_quantity=batch.remaining_quantity,
        split_penalty_k=config.split_penalty_k,
        logistics_weight_mu=config.logistics_weight_mu,
    )

    if not opt_result.selections:
        for req in pending_requests:
            req.status = RequestStatus.not_selected
        sync_batch_quantity_and_status(db, batch, allow_unallocated=True)
        log_audit(
            db,
            action="batch.unallocated",
            target_type="food_batch",
            target_id=batch.id,
            actor=actor,
            reason=reason,
            details={"solver_scenario": opt_result.scenario},
        )
        if commit:
            db.commit()
        realtime_hub.publish_sync(
            "batch.allocated", {"batch_id": batch.id, "status": batch.status.value}
        )
        return []

    if opt_result.total_allocated_meals > batch.remaining_quantity:
        raise ValueError("Allocation exceeds remaining batch quantity")

    selected_request_ids = {s.request_id for s in opt_result.selections}
    confirm_deadline = current_time + timedelta(minutes=config.confirmation_ttl_minutes)
    created_allocations: list[Allocation] = []

    for sel in opt_result.selections:
        req, taker, elig, breakdown = scored_by_request[sel.request_id]
        allocation = allocation_repo.create_allocation(
            db,
            Allocation(
                batch_id=batch.id,
                request_id=req.id,
                taker_id=taker.id,
                allocated_meals=sel.allocated_meals,
                pickup_code=generate_pickup_code(),
                status=AllocationStatus.awaiting_confirmation,
                is_manual_override=False,
                priority_score=breakdown.priority_score,
                score_breakdown_json={
                    **breakdown.to_dict(),
                    "solver_scenario": opt_result.scenario,
                    "single_objective": opt_result.single_objective,
                    "multi_objective": opt_result.multi_objective,
                    "cap_meals": elig.cap_meals,
                    "min_pickup_meals": elig.min_pickup_meals,
                },
                distance_km=elig.distance_km,
                eta_minutes=elig.eta_minutes,
                confirm_expires_at=confirm_deadline,
            ),
        )
        created_allocations.append(allocation)

        req.status = RequestStatus.allocated
        record_fairness_delta(
            db,
            taker.id,
            meals_offered=sel.allocated_meals,
            period_date=current_time.date(),
        )
        create_notification(
            db,
            user_id=taker.user_id,
            title="Meals Allocated — Confirm Pickup",
            body=(
                f"You have been allocated {sel.allocated_meals} meals from '{batch.title}'. "
                f"Please confirm within {config.confirmation_ttl_minutes} minutes."
            ),
            notif_type="allocation_assigned",
        )

    for req in pending_requests:
        if req.id not in selected_request_ids:
            req.status = RequestStatus.not_selected
            taker = user_repo.get_taker_by_id(db, req.taker_id)
            if taker is not None:
                create_notification(
                    db,
                    user_id=taker.user_id,
                    title="Request Not Selected",
                    body=f"Your request for '{batch.title}' was not selected in this round.",
                    notif_type="request_not_selected",
                )

    sync_batch_quantity_and_status(db, batch)

    create_notification(
        db,
        user_id=provider.user_id,
        title="Batch Allocated",
        body=(
            f"'{batch.title}' has been matched with {len(created_allocations)} "
            f"organization(s) for {opt_result.total_allocated_meals} meals."
        ),
        notif_type="batch_allocated",
    )

    log_audit(
        db,
        action="batch.allocated",
        target_type="food_batch",
        target_id=batch.id,
        actor=actor,
        reason=reason,
        details={
            "scenario": opt_result.scenario,
            "single_objective": opt_result.single_objective,
            "multi_objective": opt_result.multi_objective,
            "total_allocated_meals": opt_result.total_allocated_meals,
            "remaining_quantity": batch.remaining_quantity,
            "allocations": [
                {
                    "allocation_id": a.id,
                    "taker_id": a.taker_id,
                    "allocated_meals": a.allocated_meals,
                    "priority_score": a.priority_score,
                }
                for a in created_allocations
            ],
        },
    )

    if commit:
        db.commit()

    realtime_hub.publish_sync(
        "batch.allocated",
        {"batch_id": batch.id, "status": batch.status.value},
    )
    return created_allocations


def release_and_reallocate(
    db: Session,
    allocation_id: int,
    *,
    new_status: AllocationStatus,
    reason: str,
    avoidable_failure: bool = False,
    actor: User | None = None,
    now: datetime | None = None,
    commit: bool = True,
) -> list[Allocation]:
    """Release an allocation (declined, expired, no_show) and automatically roll over meals."""
    current_time = now or utcnow()

    allocation = allocation_repo.get_allocation_by_id(db, allocation_id, for_update=True)
    if allocation is None:
        return []

    if allocation.status not in (
        AllocationStatus.awaiting_confirmation,
        AllocationStatus.confirmed,
    ):
        return []

    batch = batch_repo.get_batch_by_id(db, allocation.batch_id, for_update=True)
    if batch is None:
        return []

    released_meals = allocation.allocated_meals
    allocation.status = new_status
    allocation.failure_reason = reason
    allocation.avoidable_taker_failure = avoidable_failure

    if allocation.request_id is not None:
        orig_req = batch_repo.get_request_by_id(db, allocation.request_id)
        if orig_req is not None and orig_req.status == RequestStatus.allocated:
            orig_req.status = RequestStatus.not_selected

    db.flush()

    taker = user_repo.get_taker_by_id(db, allocation.taker_id)
    if taker is not None and avoidable_failure:
        taker.avoidable_failures += 1
        recalculate_taker_reliability_score(db, taker)

    sync_batch_quantity_and_status(db, batch)

    log_audit(
        db,
        action=f"allocation.{new_status.value}",
        target_type="allocation",
        target_id=allocation.id,
        actor=actor,
        reason=reason,
        details={
            "batch_id": batch.id,
            "taker_id": allocation.taker_id,
            "released_meals": released_meals,
            "avoidable_failure": avoidable_failure,
            "remaining_quantity": batch.remaining_quantity,
        },
    )

    blocked_taker_ids = allocation_repo.list_blocked_taker_ids_for_rollover(db, batch.id)
    blocked_taker_ids.add(allocation.taker_id)

    reopened_count = 0
    if (
        batch.remaining_quantity > 0
        and not batch.auto_allocate_paused
        and batch.pickup_end > current_time
        and batch.status not in (BatchStatus.cancelled, BatchStatus.expired)
    ):
        not_selected_reqs = batch_repo.list_requests_for_batch(
            db, batch.id, status=RequestStatus.not_selected
        )
        for req in not_selected_reqs:
            if req.taker_id not in blocked_taker_ids:
                req.status = RequestStatus.pending
                reopened_count += 1
        db.flush()

    new_allocations: list[Allocation] = []
    if reopened_count > 0:
        new_allocations = allocate_batch_requests(
            db,
            batch.id,
            exclude_taker_ids=blocked_taker_ids,
            actor=actor,
            reason=f"Automatic rollover after allocation #{allocation.id} {new_status.value}",
            now=current_time,
            commit=False,
        )
    else:
        sync_batch_quantity_and_status(db, batch, allow_unallocated=True)

    if commit:
        db.commit()

    realtime_hub.publish_sync(
        "allocation.updated",
        {
            "batch_id": batch.id,
            "allocation_id": allocation.id,
            "status": allocation.status.value,
        },
    )
    return new_allocations
