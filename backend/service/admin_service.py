"""Admin Control Center business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from database import utcnow
from dtos.admin_dtos import (
    AdminAllocationDetail,
    AdminAllocationOverrideRequest,
    AdminBatchDetail,
    AdminIssueItem,
    AdminKpis,
    AdminLiveResponse,
    AdminManualAssignRequest,
    AdminProviderSummary,
    AdminReasonRequest,
    AdminRequestDetail,
    AdminTakerSummary,
    AdminUserItem,
    AuditLogResponse,
    EngineConfigResponse,
    EngineConfigUpdate,
)
from models import Allocation, AllocationStatus, BatchStatus, FoodBatch, User
from repo import allocation_repo, batch_repo, engine_repo, user_repo
from service.allocator import (
    allocate_batch_requests,
    generate_pickup_code,
    log_audit,
    sync_batch_quantity_and_status,
)
from service.fairness import compute_decayed_fairness_scores, record_fairness_delta
from service.notifications import create_notification
from service.realtime import realtime_hub
from service.routing import estimate_route


def _serialize_admin_allocation(db: Session, alloc: Allocation) -> AdminAllocationDetail:
    taker = user_repo.get_taker_by_id(db, alloc.taker_id)
    return AdminAllocationDetail(
        id=alloc.id,
        batch_id=alloc.batch_id,
        request_id=alloc.request_id,
        taker_id=alloc.taker_id,
        taker_organization=taker.organization_name if taker else "",
        allocated_meals=alloc.allocated_meals,
        pickup_code=alloc.pickup_code,
        status=alloc.status,
        is_manual_override=alloc.is_manual_override,
        priority_score=alloc.priority_score,
        score_breakdown_json=alloc.score_breakdown_json,
        distance_km=alloc.distance_km,
        eta_minutes=alloc.eta_minutes,
        confirm_expires_at=alloc.confirm_expires_at,
        confirmed_at=alloc.confirmed_at,
        collected_at=alloc.collected_at,
        collected_meals=alloc.collected_meals,
        distributed_meals=alloc.distributed_meals,
        failure_reason=alloc.failure_reason,
        avoidable_taker_failure=alloc.avoidable_taker_failure,
        created_at=alloc.created_at,
    )


def _serialize_admin_batch(db: Session, batch: FoodBatch) -> AdminBatchDetail:
    provider = user_repo.get_provider_by_id(db, batch.provider_id)
    reqs = batch_repo.list_requests_for_batch(db, batch.id)
    req_details: list[AdminRequestDetail] = []
    for req in reqs:
        taker = user_repo.get_taker_by_id(db, req.taker_id)
        req_details.append(
            AdminRequestDetail(
                id=req.id,
                batch_id=req.batch_id,
                taker_id=req.taker_id,
                taker_organization=taker.organization_name if taker else "",
                requested_meals=req.requested_meals,
                urgency_level=req.urgency_level,
                needed_by=req.needed_by,
                notes=req.notes,
                status=req.status,
                created_at=req.created_at,
            )
        )

    allocs = allocation_repo.list_allocations_for_batch(db, batch.id)
    return AdminBatchDetail(
        id=batch.id,
        provider_id=batch.provider_id,
        provider_organization=provider.organization_name if provider else "",
        title=batch.title,
        category=batch.category,
        dietary_type=batch.dietary_type,
        total_quantity=batch.total_quantity,
        remaining_quantity=batch.remaining_quantity,
        prepared_at=batch.prepared_at,
        pickup_end=batch.pickup_end,
        request_window_ends_at=batch.request_window_ends_at,
        pickup_address=batch.pickup_address,
        latitude=batch.latitude,
        longitude=batch.longitude,
        safety_confirmed=batch.safety_confirmed,
        auto_allocate_paused=batch.auto_allocate_paused,
        status=batch.status,
        created_at=batch.created_at,
        requests=req_details,
        allocations=[_serialize_admin_allocation(db, a) for a in allocs],
    )


def admin_get_live(db: Session) -> AdminLiveResponse:
    config = engine_repo.get_or_create_engine_config(db)
    db.commit()

    batches = batch_repo.list_all_batches(db)
    all_allocs = allocation_repo.list_all_allocations(db)
    providers = user_repo.list_all_providers(db)
    takers = user_repo.list_all_takers(db)
    issues = engine_repo.list_reported_issues(db)

    total_meals_listed = sum(b.total_quantity for b in batches)
    total_meals_collected = sum(
        a.collected_meals or 0
        for a in all_allocs
        if a.status == AllocationStatus.collected
    )
    pending_requests = sum(
        1
        for b in batches
        for r in batch_repo.list_requests_for_batch(db, b.id)
        if r.status.value == "pending"
    )
    awaiting_confirmation = sum(
        1 for a in all_allocs if a.status == AllocationStatus.awaiting_confirmation
    )
    utilization_pct = (
        round((total_meals_collected / total_meals_listed) * 100.0, 1)
        if total_meals_listed > 0
        else 0.0
    )
    fairness_map = compute_decayed_fairness_scores(db, takers, config) if takers else {}
    disparity_g = 0.0
    if len(fairness_map) >= 2:
        gaps = [m.share_gap for m in fairness_map.values()]
        disparity_g = round(max(gaps) - min(gaps), 4)

    kpis = AdminKpis(
        total_batches=len(batches),
        open_batches=sum(1 for b in batches if b.status == BatchStatus.open),
        pending_requests=pending_requests,
        awaiting_confirmation=awaiting_confirmation,
        active_allocations=sum(
            1
            for a in all_allocs
            if a.status
            in (AllocationStatus.awaiting_confirmation, AllocationStatus.confirmed)
        ),
        completed_allocations=sum(
            1 for a in all_allocs if a.status == AllocationStatus.collected
        ),
        total_meals_listed=total_meals_listed,
        total_meals_allocated=sum(
            a.allocated_meals
            for a in all_allocs
            if a.status in allocation_repo.ACTIVE_ALLOCATION_STATUSES
        ),
        total_meals_collected=total_meals_collected,
        utilization_pct=utilization_pct,
        fairness_disparity_g=disparity_g,
        reported_issues_count=len(issues),
    )

    provider_summaries: list[AdminProviderSummary] = []
    for p in providers:
        user = user_repo.get_user_by_id(db, p.user_id)
        provider_summaries.append(
            AdminProviderSummary(
                id=p.id,
                user_id=p.user_id,
                email=user.email if user else "",
                organization_name=p.organization_name,
                provider_type=p.provider_type,
                latitude=p.latitude,
                longitude=p.longitude,
                is_active=user.is_active if user else False,
                quality_score=p.quality_score,
                rating_count=p.rating_count,
                completed_donations=p.completed_donations,
                total_meals_donated=p.total_meals_donated,
            )
        )

    taker_summaries: list[AdminTakerSummary] = []
    for t in takers:
        user = user_repo.get_user_by_id(db, t.user_id)
        taker_summaries.append(
            AdminTakerSummary(
                id=t.id,
                user_id=t.user_id,
                email=user.email if user else "",
                organization_name=t.organization_name,
                taker_type=t.taker_type,
                latitude=t.latitude,
                longitude=t.longitude,
                is_active=user.is_active if user else False,
                is_verified=t.is_verified,
                service_radius_km=t.service_radius_km,
                max_capacity_meals=t.max_capacity_meals,
                reliability_score=t.reliability_score,
                completed_pickups=t.completed_pickups,
                avoidable_failures=t.avoidable_failures,
            )
        )

    issue_items = [
        AdminIssueItem(
            feedback_id=fb.id,
            allocation_id=fb.allocation_id,
            author_id=fb.author_id,
            target_role=fb.target_role,
            comment=fb.comment,
            created_at=fb.created_at,
        )
        for fb in issues
    ]

    return AdminLiveResponse(
        kpis=kpis,
        engine_config=EngineConfigResponse.model_validate(config),
        batches=[_serialize_admin_batch(db, b) for b in batches],
        providers=provider_summaries,
        takers=taker_summaries,
        reported_issues=issue_items,
    )


def admin_read_engine_config(db: Session) -> EngineConfigResponse:
    config = engine_repo.get_or_create_engine_config(db)
    db.commit()
    return EngineConfigResponse.model_validate(config)


def admin_update_engine_config(
    db: Session, admin_user: User, payload: EngineConfigUpdate
) -> EngineConfigResponse:
    config = engine_repo.get_or_create_engine_config(db)
    updates = payload.model_dump(exclude_unset=True, exclude={"reason"})
    if not updates:
        return EngineConfigResponse.model_validate(config)

    candidate_weights = [
        updates.get("weight_urgency", config.weight_urgency),
        updates.get("weight_demand", config.weight_demand),
        updates.get("weight_fairness", config.weight_fairness),
        updates.get("weight_travel", config.weight_travel),
        updates.get("weight_quality", config.weight_quality),
        updates.get("weight_reliability", config.weight_reliability),
    ]
    if sum(candidate_weights) <= 0.0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one scoring weight must be greater than 0",
        )

    changes: dict[str, dict[str, object]] = {}
    for field_name, new_val in updates.items():
        old_val = getattr(config, field_name)
        if old_val != new_val:
            setattr(config, field_name, new_val)
            changes[field_name] = {"old": old_val, "new": new_val}

    config.updated_at = utcnow()
    log_audit(
        db,
        action="engine_config.updated",
        target_type="engine_config",
        target_id=config.id,
        actor=admin_user,
        reason=payload.reason or "Admin updated live engine configuration",
        details={"changes": changes},
    )
    db.commit()
    db.refresh(config)

    realtime_hub.publish_sync("engine_config.updated", {"status": "updated"})
    return EngineConfigResponse.model_validate(config)


def admin_toggle_batch_pause(
    db: Session, admin_user: User, batch_id: int, payload: AdminReasonRequest | None
) -> AdminBatchDetail:
    batch = batch_repo.get_batch_by_id(db, batch_id, for_update=True)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found"
        )

    batch.auto_allocate_paused = not batch.auto_allocate_paused
    log_audit(
        db,
        action="batch.pause_toggled",
        target_type="food_batch",
        target_id=batch.id,
        actor=admin_user,
        reason=(payload.reason if payload else "Admin toggled auto-allocation pause"),
        details={"auto_allocate_paused": batch.auto_allocate_paused},
    )
    db.commit()
    db.refresh(batch)

    realtime_hub.publish_sync(
        "allocation.updated", {"batch_id": batch.id, "status": batch.status.value}
    )
    return _serialize_admin_batch(db, batch)


def admin_force_allocate(
    db: Session, admin_user: User, batch_id: int, payload: AdminReasonRequest | None
) -> AdminBatchDetail:
    batch = batch_repo.get_batch_by_id(db, batch_id)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found"
        )
    if batch.status in (BatchStatus.cancelled, BatchStatus.expired, BatchStatus.completed):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot allocate batch in status '{batch.status.value}'",
        )

    allocate_batch_requests(
        db,
        batch.id,
        actor=admin_user,
        reason=(payload.reason if payload else "Admin triggered force allocation"),
        commit=True,
    )
    db.refresh(batch)
    return _serialize_admin_batch(db, batch)


def admin_manual_assign(
    db: Session, admin_user: User, batch_id: int, payload: AdminManualAssignRequest
) -> AdminAllocationDetail:
    batch = batch_repo.get_batch_by_id(db, batch_id, for_update=True)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found"
        )
    if batch.status in (BatchStatus.cancelled, BatchStatus.expired, BatchStatus.completed):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot manually assign batch in status '{batch.status.value}'",
        )

    taker = user_repo.get_taker_by_id(db, payload.taker_id)
    if taker is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Taker profile not found"
        )
    taker_user = user_repo.get_user_by_id(db, taker.user_id)
    if taker_user is None or not taker_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target taker account is inactive",
        )

    active_meals = allocation_repo.sum_active_allocated_meals(db, batch.id)
    remaining = batch.total_quantity - active_meals
    if payload.allocated_meals > remaining:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Requested {payload.allocated_meals} meals exceeds "
                f"remaining quantity ({remaining})"
            ),
        )

    config = engine_repo.get_or_create_engine_config(db)
    now = utcnow()
    route = estimate_route(taker.latitude, taker.longitude, batch.latitude, batch.longitude)

    allocation = allocation_repo.create_allocation(
        db,
        Allocation(
            batch_id=batch.id,
            request_id=None,
            taker_id=taker.id,
            allocated_meals=payload.allocated_meals,
            pickup_code=generate_pickup_code(),
            status=AllocationStatus.awaiting_confirmation,
            is_manual_override=True,
            priority_score=None,
            score_breakdown_json={"manual_assignment": True, "reason": payload.reason},
            distance_km=route.distance_km,
            eta_minutes=route.eta_minutes,
            confirm_expires_at=now + timedelta(minutes=config.confirmation_ttl_minutes),
        ),
    )

    sync_batch_quantity_and_status(db, batch)
    record_fairness_delta(
        db, taker.id, meals_offered=payload.allocated_meals, period_date=now.date()
    )

    create_notification(
        db,
        user_id=taker.user_id,
        title="Manual Pickup Assigned",
        body=(
            f"You have been assigned {payload.allocated_meals} meals from '{batch.title}'. "
            f"Please confirm within {config.confirmation_ttl_minutes} minutes."
        ),
        notif_type="allocation_assigned",
    )
    provider = user_repo.get_provider_by_id(db, batch.provider_id)
    if provider is not None:
        create_notification(
            db,
            user_id=provider.user_id,
            title="Pickup Assigned",
            body=(
                f"{taker.organization_name} was assigned {payload.allocated_meals} meals "
                f"from '{batch.title}'."
            ),
            notif_type="batch_allocated",
        )

    log_audit(
        db,
        action="allocation.manual_assign",
        target_type="allocation",
        target_id=allocation.id,
        actor=admin_user,
        reason=payload.reason,
        details={
            "batch_id": batch.id,
            "taker_id": taker.id,
            "allocated_meals": payload.allocated_meals,
            "remaining_quantity": batch.remaining_quantity,
        },
    )
    db.commit()
    db.refresh(allocation)

    realtime_hub.publish_sync(
        "allocation.updated",
        {
            "batch_id": batch.id,
            "allocation_id": allocation.id,
            "status": allocation.status.value,
        },
    )
    return _serialize_admin_allocation(db, allocation)


def admin_override_allocation(
    db: Session,
    admin_user: User,
    allocation_id: int,
    payload: AdminAllocationOverrideRequest,
) -> AdminAllocationDetail:
    allocation = allocation_repo.get_allocation_by_id(db, allocation_id, for_update=True)
    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Allocation not found"
        )
    if allocation.status not in (
        AllocationStatus.awaiting_confirmation,
        AllocationStatus.confirmed,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot override allocation in status '{allocation.status.value}'",
        )

    batch = batch_repo.get_batch_by_id(db, allocation.batch_id, for_update=True)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found"
        )

    old_taker_id = allocation.taker_id
    old_meals = allocation.allocated_meals
    new_meals = (
        payload.allocated_meals if payload.allocated_meals is not None else old_meals
    )
    new_taker_id = payload.taker_id if payload.taker_id is not None else old_taker_id

    other_active_meals = (
        allocation_repo.sum_active_allocated_meals(db, batch.id) - old_meals
    )
    max_allowed = batch.total_quantity - other_active_meals
    if new_meals > max_allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Cannot set allocated_meals to {new_meals}; "
                f"only {max_allowed} meal(s) available on batch"
            ),
        )

    new_taker = user_repo.get_taker_by_id(db, new_taker_id)
    if new_taker is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Target taker not found"
        )
    new_taker_user = user_repo.get_user_by_id(db, new_taker.user_id)
    if new_taker_user is None or not new_taker_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target taker account is inactive",
        )

    now = utcnow()
    config = engine_repo.get_or_create_engine_config(db)

    allocation.allocated_meals = new_meals
    allocation.is_manual_override = True

    if new_taker_id != old_taker_id:
        old_taker = user_repo.get_taker_by_id(db, old_taker_id)
        if old_taker is not None:
            create_notification(
                db,
                user_id=old_taker.user_id,
                title="Allocation Reassigned",
                body=(
                    f"Your allocation for '{batch.title}' was reassigned "
                    "by an administrator."
                ),
                notif_type="allocation_reassigned",
            )
        route = estimate_route(
            new_taker.latitude, new_taker.longitude, batch.latitude, batch.longitude
        )
        allocation.taker_id = new_taker.id
        allocation.request_id = None
        allocation.pickup_code = generate_pickup_code()
        allocation.otp_failed_attempts = 0
        allocation.status = AllocationStatus.awaiting_confirmation
        allocation.confirmed_at = None
        allocation.confirm_expires_at = now + timedelta(
            minutes=config.confirmation_ttl_minutes
        )
        allocation.distance_km = route.distance_km
        allocation.eta_minutes = route.eta_minutes
        create_notification(
            db,
            user_id=new_taker.user_id,
            title="Pickup Assigned by Admin",
            body=(
                f"You have been assigned {new_meals} meals from '{batch.title}'. "
                f"Please confirm within {config.confirmation_ttl_minutes} minutes."
            ),
            notif_type="allocation_assigned",
        )

    sync_batch_quantity_and_status(db, batch)

    log_audit(
        db,
        action="allocation.override",
        target_type="allocation",
        target_id=allocation.id,
        actor=admin_user,
        reason=payload.reason,
        details={
            "batch_id": batch.id,
            "old_taker_id": old_taker_id,
            "new_taker_id": allocation.taker_id,
            "old_meals": old_meals,
            "new_meals": allocation.allocated_meals,
            "remaining_quantity": batch.remaining_quantity,
        },
    )
    db.commit()
    db.refresh(allocation)

    realtime_hub.publish_sync(
        "allocation.updated",
        {
            "batch_id": batch.id,
            "allocation_id": allocation.id,
            "status": allocation.status.value,
        },
    )
    return _serialize_admin_allocation(db, allocation)


def admin_cancel_allocation(
    db: Session, admin_user: User, allocation_id: int, payload: AdminReasonRequest | None
) -> AdminAllocationDetail:
    allocation = allocation_repo.get_allocation_by_id(db, allocation_id, for_update=True)
    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Allocation not found"
        )
    if allocation.status not in (
        AllocationStatus.awaiting_confirmation,
        AllocationStatus.confirmed,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel allocation in status '{allocation.status.value}'",
        )

    batch = batch_repo.get_batch_by_id(db, allocation.batch_id, for_update=True)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found"
        )

    reason = payload.reason if payload else "Cancelled by administrator"
    released_meals = allocation.allocated_meals
    allocation.status = AllocationStatus.cancelled
    allocation.failure_reason = reason
    allocation.avoidable_taker_failure = False
    allocation.is_manual_override = True

    db.flush()
    sync_batch_quantity_and_status(db, batch, allow_unallocated=True)

    taker = user_repo.get_taker_by_id(db, allocation.taker_id)
    if taker is not None:
        create_notification(
            db,
            user_id=taker.user_id,
            title="Allocation Cancelled",
            body=(
                f"Your allocation of {released_meals} meals for "
                f"'{batch.title}' was cancelled."
            ),
            notif_type="allocation_cancelled",
        )

    log_audit(
        db,
        action="allocation.cancelled",
        target_type="allocation",
        target_id=allocation.id,
        actor=admin_user,
        reason=reason,
        details={
            "batch_id": batch.id,
            "taker_id": allocation.taker_id,
            "released_meals": released_meals,
            "remaining_quantity": batch.remaining_quantity,
        },
    )
    db.commit()
    db.refresh(allocation)

    realtime_hub.publish_sync(
        "allocation.updated",
        {
            "batch_id": batch.id,
            "allocation_id": allocation.id,
            "status": allocation.status.value,
        },
    )
    return _serialize_admin_allocation(db, allocation)


def admin_list_audit_logs(db: Session, limit: int) -> list[AuditLogResponse]:
    logs = engine_repo.list_audit_logs(db, limit=limit)
    return [AuditLogResponse.model_validate(entry) for entry in logs]


def admin_list_users(db: Session) -> list[AdminUserItem]:
    users = user_repo.list_all_users(db)
    return [AdminUserItem.model_validate(u) for u in users]


def admin_toggle_user_active(
    db: Session, admin_user: User, user_id: int, payload: AdminReasonRequest | None
) -> AdminUserItem:
    if user_id == admin_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot suspend your own admin account",
        )
    user = user_repo.get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
        )

    user.is_active = not user.is_active
    log_audit(
        db,
        action="user.active_toggled",
        target_type="user",
        target_id=user.id,
        actor=admin_user,
        reason=(payload.reason if payload else "Admin toggled user active status"),
        details={"email": user.email, "is_active": user.is_active},
    )
    db.commit()
    db.refresh(user)
    return AdminUserItem.model_validate(user)
