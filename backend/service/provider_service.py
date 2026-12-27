"""Provider Portal business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from collections import defaultdict
import csv
from datetime import datetime, timedelta, timezone
import io
import secrets

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from config import settings
from database import utcnow
from dtos.auth_dtos import FeedbackResponse
from dtos.provider_dtos import (
    BatchCreateRequest,
    CategoryMealPoint,
    HandoverRequest,
    MilestoneItem,
    MonthlyMealPoint,
    NoShowRequest,
    ProviderActionResponse,
    ProviderAnalyticsResponse,
    ProviderAssignedAllocation,
    ProviderBatchResponse,
    ProviderDashboardActiveBatch,
    ProviderDashboardActivityItem,
    ProviderDashboardBatchAlloc,
    ProviderDashboardKpis,
    ProviderDashboardResponse,
    ProviderFeedbackItem,
    ProviderFeedbackRequest,
    ProviderHistoryItem,
)
from models import (
    Allocation,
    AllocationStatus,
    BatchStatus,
    Feedback,
    FoodBatch,
    ProviderProfile,
    User,
)
from repo import allocation_repo, batch_repo, engine_repo, user_repo
from service.allocator import log_audit, release_and_reallocate, sync_batch_quantity_and_status
from service.fairness import recalculate_taker_reliability_score, record_fairness_delta
from service.notifications import create_notification
from service.realtime import realtime_hub


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _require_provider_profile(db: Session, user: User) -> ProviderProfile:
    profile = user_repo.get_provider_by_user_id(db, user.id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Provider profile not found"
        )
    return profile


def _require_owned_allocation(
    db: Session, allocation_id: int, provider: ProviderProfile
) -> tuple[Allocation, FoodBatch]:
    allocation = allocation_repo.get_allocation_by_id(db, allocation_id, for_update=True)
    if allocation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Allocation not found")
    batch = batch_repo.get_batch_by_id(db, allocation.batch_id, for_update=True)
    if batch is None or batch.provider_id != provider.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Allocation does not belong to your organization",
        )
    return allocation, batch


def _serialize_provider_batch(db: Session, batch: FoodBatch) -> ProviderBatchResponse:
    request_count = batch_repo.count_requests_for_batch(db, batch.id)
    assigned: list[ProviderAssignedAllocation] = []

    # Strict privacy rule: while open, providers see ONLY request_count.
    if batch.status != BatchStatus.open:
        allocs = allocation_repo.list_allocations_for_batch(db, batch.id, active_only=True)
        for alloc in allocs:
            taker = user_repo.get_taker_by_id(db, alloc.taker_id)
            assigned.append(
                ProviderAssignedAllocation(
                    id=alloc.id,
                    taker_organization=(
                        taker.organization_name if taker else "Assigned Organization"
                    ),
                    taker_contact_phone=taker.contact_phone if taker else "",
                    allocated_meals=alloc.allocated_meals,
                    status=alloc.status,
                    confirm_expires_at=alloc.confirm_expires_at,
                    confirmed_at=alloc.confirmed_at,
                    collected_at=alloc.collected_at,
                    collected_meals=alloc.collected_meals,
                    distributed_meals=alloc.distributed_meals,
                )
            )

    allocated_total = sum(a.allocated_meals for a in assigned)
    winner_count = len(assigned)

    return ProviderBatchResponse(
        id=batch.id,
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
        description=batch.description,
        handling_notes=batch.handling_notes,
        photo_url=batch.photo_url,
        safety_confirmed=batch.safety_confirmed,
        status=batch.status,
        created_at=batch.created_at,
        request_count=request_count,
        allocated_total=allocated_total,
        winner_count=winner_count,
        assigned_allocations=assigned,
    )


def provider_list_batches(
    db: Session,
    user: User,
    *,
    status_filter: str | None = None,
    category: str | None = None,
    search: str | None = None,
) -> list[ProviderBatchResponse]:
    provider = _require_provider_profile(db, user)
    batches = batch_repo.list_batches_by_provider(db, provider.id)
    if status_filter and status_filter.lower() != "all":
        want = status_filter.strip().lower()
        batches = [b for b in batches if b.status.value == want]
    if category and category.lower() != "all":
        want_cat = category.strip().lower()
        batches = [b for b in batches if b.category.lower() == want_cat]
    if search and search.strip():
        needle = search.strip().lower()
        batches = [
            b
            for b in batches
            if needle in b.title.lower() or needle in (b.description or "").lower()
        ]
    return [_serialize_provider_batch(db, b) for b in batches]


def provider_create_batch(
    db: Session, user: User, payload: BatchCreateRequest
) -> ProviderBatchResponse:
    if not payload.safety_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Food safety confirmation is required before publishing a batch",
        )

    now = utcnow()
    prepared_at = _ensure_utc(payload.prepared_at)
    pickup_end = _ensure_utc(payload.pickup_end)

    if pickup_end <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="pickup_end must be in the future",
        )
    if pickup_end <= prepared_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="pickup_end must be after prepared_at",
        )

    provider = _require_provider_profile(db, user)
    config = engine_repo.get_or_create_engine_config(db)
    window_end = min(now + timedelta(minutes=config.request_window_minutes), pickup_end)

    batch = batch_repo.create_batch(
        db,
        FoodBatch(
            provider_id=provider.id,
            title=payload.title.strip(),
            category=payload.category.strip().lower(),
            dietary_type=payload.dietary_type,
            total_quantity=payload.total_quantity,
            remaining_quantity=payload.total_quantity,
            prepared_at=prepared_at,
            pickup_end=pickup_end,
            request_window_ends_at=window_end,
            pickup_address=payload.pickup_address.strip(),
            latitude=payload.latitude,
            longitude=payload.longitude,
            description=payload.description,
            handling_notes=payload.handling_notes,
            photo_url=payload.photo_url,
            safety_confirmed=True,
            auto_allocate_paused=False,
            status=BatchStatus.open,
        ),
    )

    log_audit(
        db,
        action="batch.created",
        target_type="food_batch",
        target_id=batch.id,
        actor=user,
        reason="Provider published surplus food batch",
        details={
            "total_quantity": batch.total_quantity,
            "dietary_type": batch.dietary_type.value,
            "request_window_ends_at": window_end.isoformat(),
        },
    )
    db.commit()
    db.refresh(batch)

    realtime_hub.publish_sync(
        "batch.created", {"batch_id": batch.id, "status": batch.status.value}
    )
    return _serialize_provider_batch(db, batch)


def provider_verify_handover(
    db: Session, user: User, allocation_id: int, payload: HandoverRequest
) -> ProviderActionResponse:
    provider = _require_provider_profile(db, user)
    allocation, batch = _require_owned_allocation(db, allocation_id, provider)

    if allocation.status != AllocationStatus.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Handover requires a confirmed allocation "
                f"(current status: {allocation.status.value})"
            ),
        )

    if allocation.otp_failed_attempts >= settings.MAX_OTP_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum wrong OTP attempts reached for this allocation. Contact admin.",
        )

    if not secrets.compare_digest(payload.pickup_code.strip(), allocation.pickup_code):
        allocation.otp_failed_attempts += 1
        attempts_left = max(0, settings.MAX_OTP_ATTEMPTS - allocation.otp_failed_attempts)
        if attempts_left == 0:
            log_audit(
                db,
                action="allocation.otp_locked",
                target_type="allocation",
                target_id=allocation.id,
                actor=user,
                reason="Maximum failed OTP verification attempts exceeded",
                details={"failed_attempts": allocation.otp_failed_attempts},
            )
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Invalid pickup code. Maximum attempts exceeded; allocation OTP locked.",
            )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid pickup code ({attempts_left} attempt(s) remaining)",
        )

    if payload.collected_meals > allocation.allocated_meals:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="collected_meals cannot exceed allocated_meals",
        )

    distributed_meals = (
        payload.distributed_meals
        if payload.distributed_meals is not None
        else payload.collected_meals
    )
    if distributed_meals > payload.collected_meals:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="distributed_meals cannot exceed collected_meals",
        )

    now = utcnow()
    allocation.status = AllocationStatus.collected
    allocation.collected_at = now
    allocation.collected_meals = payload.collected_meals
    allocation.distributed_meals = distributed_meals

    provider.completed_donations += 1
    provider.total_meals_donated += payload.collected_meals

    taker = user_repo.get_taker_by_id(db, allocation.taker_id)
    if taker is not None:
        taker.completed_pickups += 1
        recalculate_taker_reliability_score(db, taker)
        record_fairness_delta(
            db,
            taker.id,
            meals_received=payload.collected_meals,
            meals_distributed=distributed_meals,
            period_date=now.date(),
        )
        create_notification(
            db,
            user_id=taker.user_id,
            title="Pickup Completed",
            body=(
                f"Handover verified for '{batch.title}': {payload.collected_meals} meals collected. "
                "Please rate the food quality."
            ),
            notif_type="handover_completed",
        )

    sync_batch_quantity_and_status(db, batch)

    log_audit(
        db,
        action="allocation.collected",
        target_type="allocation",
        target_id=allocation.id,
        actor=user,
        reason="OTP handover verified",
        details={
            "batch_id": batch.id,
            "collected_meals": payload.collected_meals,
            "distributed_meals": distributed_meals,
        },
    )
    db.commit()

    realtime_hub.publish_sync(
        "allocation.updated",
        {
            "batch_id": batch.id,
            "allocation_id": allocation.id,
            "status": allocation.status.value,
        },
    )
    return ProviderActionResponse(
        status="ok",
        allocation_id=allocation.id,
        allocation_status=allocation.status,
        batch_id=batch.id,
        batch_status=batch.status,
        remaining_quantity=batch.remaining_quantity,
        message="Handover verified and pickup completed",
    )


def provider_report_no_show(
    db: Session, user: User, allocation_id: int, payload: NoShowRequest | None = None
) -> ProviderActionResponse:
    req = payload or NoShowRequest()
    payload = req
    provider = _require_provider_profile(db, user)
    allocation, batch = _require_owned_allocation(db, allocation_id, provider)

    if allocation.status not in (
        AllocationStatus.awaiting_confirmation,
        AllocationStatus.confirmed,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot mark no-show for allocation in status '{allocation.status.value}'",
        )

    rolled = release_and_reallocate(
        db,
        allocation.id,
        new_status=AllocationStatus.no_show,
        reason=payload.reason,
        avoidable_failure=payload.avoidable_taker_failure,
        actor=user,
        commit=True,
    )
    db.refresh(allocation)
    db.refresh(batch)

    msg = (
        f"No-show recorded and meals rolled over to {len(rolled)} requester(s)"
        if rolled
        else "No-show recorded and meals released back to batch"
    )
    return ProviderActionResponse(
        status="ok",
        allocation_id=allocation.id,
        allocation_status=allocation.status,
        batch_id=batch.id,
        batch_status=batch.status,
        remaining_quantity=batch.remaining_quantity,
        message=msg,
    )


def provider_submit_feedback(
    db: Session, user: User, allocation_id: int, payload: ProviderFeedbackRequest
) -> FeedbackResponse:
    provider = _require_provider_profile(db, user)
    allocation, _ = _require_owned_allocation(db, allocation_id, provider)

    if allocation.status not in (AllocationStatus.collected, AllocationStatus.no_show):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Feedback can only be submitted after handover or no-show",
        )

    if engine_repo.get_feedback_by_allocation_and_author(db, allocation.id, user.id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Feedback has already been submitted for this allocation",
        )

    fb = engine_repo.create_feedback(
        db,
        Feedback(
            allocation_id=allocation.id,
            author_id=user.id,
            target_role="taker",
            punctuality_rating=payload.punctuality_rating,
            communication_rating=payload.communication_rating,
            quantity_matched=payload.quantity_matched,
            comment=payload.comment,
            issue_reported=payload.issue_reported,
        ),
    )

    taker = user_repo.get_taker_by_id(db, allocation.taker_id)
    if taker is not None:
        recalculate_taker_reliability_score(db, taker)

    log_audit(
        db,
        action="feedback.provider_submitted",
        target_type="allocation",
        target_id=allocation.id,
        actor=user,
        reason="Provider rated taker pickup",
        details={"issue_reported": payload.issue_reported},
    )
    db.commit()
    db.refresh(fb)
    return FeedbackResponse.model_validate(fb)


def _compute_provider_metrics(db: Session, provider: ProviderProfile):
    batches = batch_repo.list_batches_by_provider(db, provider.id)
    batch_ids = [b.id for b in batches]
    all_allocs = [
        a for bid in batch_ids for a in allocation_repo.list_allocations_for_batch(db, bid)
    ]
    collected = [a for a in all_allocs if a.status == AllocationStatus.collected]
    orgs_reached = len({a.taker_id for a in collected})
    terminal_allocs = [
        a
        for a in all_allocs
        if a.status
        in (
            AllocationStatus.collected,
            AllocationStatus.no_show,
            AllocationStatus.expired,
            AllocationStatus.declined,
        )
    ]
    completion_rate = (
        round((len(collected) / len(terminal_allocs)) * 100.0, 1)
        if terminal_allocs
        else (100.0 if provider.completed_donations > 0 else 0.0)
    )
    monthly: dict[str, int] = defaultdict(int)
    by_cat: dict[str, int] = defaultdict(int)
    batch_map = {b.id: b for b in batches}
    for alloc in collected:
        ts = alloc.collected_at or alloc.created_at
        key = ts.strftime("%b %Y")
        meals = alloc.collected_meals or alloc.allocated_meals
        monthly[key] += meals
        b = batch_map.get(alloc.batch_id)
        if b is not None:
            by_cat[b.category.replace("_", " ").title()] += meals
    if not monthly:
        monthly[utcnow().strftime("%b %Y")] = 0
    monthly_trend = [MonthlyMealPoint(month=m, meals=v) for m, v in monthly.items()]
    category_distribution = [CategoryMealPoint(category=k, meals=v) for k, v in by_cat.items()]
    return batches, collected, orgs_reached, completion_rate, monthly_trend, category_distribution


def provider_get_dashboard(db: Session, user: User) -> ProviderDashboardResponse:
    provider = _require_provider_profile(db, user)
    batches, collected, orgs_reached, completion_rate, monthly_trend, _ = _compute_provider_metrics(
        db, provider
    )
    active_batches_raw = [
        b
        for b in batches
        if b.status in (BatchStatus.open, BatchStatus.partially_allocated, BatchStatus.allocated)
    ]
    active_batches: list[ProviderDashboardActiveBatch] = []
    for b in active_batches_raw[:6]:
        req_count = batch_repo.count_requests_for_batch(db, b.id)
        alloc_items: list[ProviderDashboardBatchAlloc] = []
        # Strict privacy rule: never reveal winning taker names while open.
        if b.status != BatchStatus.open:
            for a in allocation_repo.list_allocations_for_batch(db, b.id, active_only=True):
                taker = user_repo.get_taker_by_id(db, a.taker_id)
                alloc_items.append(
                    ProviderDashboardBatchAlloc(
                        eta_minutes=round(a.eta_minutes or 0.0, 1),
                        taker_name=taker.organization_name if taker else "Assigned Organization",
                    )
                )
        active_batches.append(
            ProviderDashboardActiveBatch(
                id=b.id,
                title=b.title,
                category=b.category,
                dietary_type=b.dietary_type,
                total_quantity=b.total_quantity,
                request_count=req_count,
                status=b.status,
                photo_url=b.photo_url,
                request_window_ends_at=b.request_window_ends_at,
                allocations=alloc_items,
            )
        )

    notifs = engine_repo.list_notifications_for_user(db, user.id, limit=8)
    recent_activity = [
        ProviderDashboardActivityItem(
            id=n.id,
            event_type=n.type,
            title=n.title,
            description=n.body,
            created_at=n.created_at,
        )
        for n in notifs
    ]

    return ProviderDashboardResponse(
        organization_name=provider.organization_name,
        kpis=ProviderDashboardKpis(
            total_meals_donated=provider.total_meals_donated,
            total_batches=len(batches),
            successful_pickups=len(collected),
            active_batches=len(active_batches_raw),
            organizations_reached=orgs_reached,
            pickup_completion_rate=completion_rate,
        ),
        active_batches=active_batches,
        recent_activity=recent_activity,
        monthly_trend=monthly_trend,
    )


def provider_get_analytics(db: Session, user: User) -> ProviderAnalyticsResponse:
    provider = _require_provider_profile(db, user)
    _, _, orgs_reached, completion_rate, monthly_trend, category_distribution = (
        _compute_provider_metrics(db, provider)
    )
    total_meals = provider.total_meals_donated
    milestone_defs = [
        (100, "First 100 Meals Shared"),
        (500, "Community Helper"),
        (1000, "Sustainability Champion"),
        (5000, "Zero-Waste Leader"),
    ]
    milestones = [
        MilestoneItem(target=t, label=lbl, achieved=total_meals >= t) for t, lbl in milestone_defs
    ]
    return ProviderAnalyticsResponse(
        total_meals_donated=total_meals,
        waste_diverted_kg=round(total_meals * 0.4, 1),
        completed_donations=provider.completed_donations,
        organizations_reached=orgs_reached,
        pickup_completion_rate=completion_rate,
        monthly_trend=monthly_trend,
        category_distribution=category_distribution,
        milestones=milestones,
    )


def provider_get_history(
    db: Session,
    user: User,
    *,
    search: str | None = None,
    status_filter: str | None = None,
) -> list[ProviderHistoryItem]:
    provider = _require_provider_profile(db, user)
    batches = batch_repo.list_batches_by_provider(db, provider.id)
    if status_filter and status_filter.lower() != "all":
        want = status_filter.strip().lower()
        batches = [b for b in batches if b.status.value == want]
    if search and search.strip():
        needle = search.strip().lower()
        batches = [b for b in batches if needle in b.title.lower()]

    items: list[ProviderHistoryItem] = []
    for b in batches:
        active_allocs = (
            []
            if b.status == BatchStatus.open
            else allocation_repo.list_allocations_for_batch(db, b.id, active_only=True)
        )
        items.append(
            ProviderHistoryItem(
                id=b.id,
                title=b.title,
                category=b.category,
                dietary_type=b.dietary_type,
                total_quantity=b.total_quantity,
                allocated_total=sum(a.allocated_meals for a in active_allocs),
                winner_count=len(active_allocs),
                status=b.status,
                created_at=b.created_at,
            )
        )
    return items


def provider_export_history_csv(db: Session, user: User) -> str:
    rows = provider_get_history(db, user)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Batch ID", "Title", "Category", "Dietary", "Total Meals", "Allocated", "Recipients", "Status", "Created At"]
    )
    for r in rows:
        writer.writerow(
            [
                r.id,
                r.title,
                r.category,
                r.dietary_type.value,
                r.total_quantity,
                r.allocated_total,
                r.winner_count,
                r.status.value,
                r.created_at.isoformat(),
            ]
        )
    return buf.getvalue()


def provider_list_feedback(db: Session, user: User) -> list[ProviderFeedbackItem]:
    _require_provider_profile(db, user)
    rows = engine_repo.list_feedback_by_author(db, user.id)
    out: list[ProviderFeedbackItem] = []
    for fb in rows:
        alloc = allocation_repo.get_allocation_by_id(db, fb.allocation_id)
        batch = batch_repo.get_batch_by_id(db, alloc.batch_id) if alloc else None
        taker = user_repo.get_taker_by_id(db, alloc.taker_id) if alloc else None
        out.append(
            ProviderFeedbackItem(
                id=fb.id,
                batch_title=batch.title if batch else "",
                taker_name=taker.organization_name if taker else "",
                punctuality_rating=fb.punctuality_rating or 0,
                communication_rating=fb.communication_rating or 0,
                comment=fb.comment or "",
                created_at=fb.created_at,
            )
        )
    return out
