"""Provider Portal business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from collections import defaultdict
import csv
from datetime import datetime, timedelta, timezone
import io
from pathlib import Path
import secrets
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from config import settings
from config import settings
from database import utcnow
from dtos.auth_dtos import FeedbackResponse
from dtos.provider_dtos import (
    BatchCreateRequest,
    BatchEventItem,
    CategoryMealPoint,
    HandoverRequest,
    ImageUploadResponse,
    MilestoneItem,
    MonthlyMealPoint,
    NoShowRequest,
    ProviderActionResponse,
    ProviderAllocationListItem,
    ProviderAnalyticsResponse,
    ProviderAssignedAllocation,
    ProviderBatchCancelRequest,
    ProviderBatchDetailResponse,
    ProviderBatchResponse,
    ProviderBatchUpdateRequest,
    ProviderDashboardActiveBatch,
    ProviderDashboardActivityItem,
    ProviderDashboardBatchAlloc,
    ProviderDashboardKpis,
    ProviderDashboardResponse,
    ProviderFeedbackItem,
    ProviderFeedbackRequest,
    ProviderHistoryItem,
    ProviderProfileDetail,
    ProviderProfileUpdateRequest,
    ProviderReceiptResponse,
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
    if not payload.save_as_draft and not payload.safety_confirmed:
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
    initial_status = BatchStatus.draft if payload.save_as_draft else BatchStatus.open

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
            safety_confirmed=payload.safety_confirmed,
            auto_allocate_paused=False,
            status=initial_status,
        ),
    )

    log_audit(
        db,
        action="batch.draft_created" if payload.save_as_draft else "batch.created",
        target_type="food_batch",
        target_id=batch.id,
        actor=user,
        reason="Provider saved surplus draft"
        if payload.save_as_draft
        else "Provider published surplus food batch",
        details={
            "total_quantity": batch.total_quantity,
            "dietary_type": batch.dietary_type.value,
            "request_window_ends_at": window_end.isoformat(),
        },
    )
    db.commit()
    db.refresh(batch)

    if not payload.save_as_draft:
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


UPLOADS_DIR = settings.resolve_uploads_dir()
ALLOWED_IMAGE_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def _require_owned_batch(db: Session, batch_id: int, provider: ProviderProfile) -> FoodBatch:
    batch = batch_repo.get_batch_by_id(db, batch_id, for_update=True)
    if batch is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found")
    if batch.provider_id != provider.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Batch does not belong to your organization",
        )
    return batch


def provider_get_batch_detail(
    db: Session, user: User, batch_id: int
) -> ProviderBatchDetailResponse:
    provider = _require_provider_profile(db, user)
    batch = _require_owned_batch(db, batch_id, provider)
    base = _serialize_provider_batch(db, batch)
    events: list[BatchEventItem] = [
        BatchEventItem(
            id=1,
            title="Batch Created",
            description=f"{batch.total_quantity} meals listed ({batch.status.value.replace('_', ' ')}).",
            created_at=batch.created_at,
        )
    ]
    if base.request_count > 0:
        events.append(
            BatchEventItem(
                id=2,
                title="Requests Received",
                description=f"{base.request_count} eligible request(s) submitted during window.",
                created_at=batch.created_at,
            )
        )
    for idx, alloc in enumerate(base.assigned_allocations, start=3):
        events.append(
            BatchEventItem(
                id=idx,
                title=f"Allocation {alloc.status.value.replace('_', ' ').title()}",
                description=f"{alloc.allocated_meals} meals assigned to {alloc.taker_organization}.",
                created_at=alloc.collected_at or alloc.confirmed_at or batch.created_at,
            )
        )
    return ProviderBatchDetailResponse(**base.model_dump(), events=events)


def provider_update_batch(
    db: Session, user: User, batch_id: int, payload: ProviderBatchUpdateRequest
) -> ProviderBatchResponse:
    provider = _require_provider_profile(db, user)
    batch = _require_owned_batch(db, batch_id, provider)
    if payload.title is not None:
        batch.title = payload.title.strip()
    if payload.description is not None:
        batch.description = payload.description
    if payload.handling_notes is not None:
        batch.handling_notes = payload.handling_notes
    if payload.photo_url is not None:
        batch.photo_url = payload.photo_url
    if payload.safety_confirmed is not None:
        batch.safety_confirmed = payload.safety_confirmed

    published = False
    if payload.publish and batch.status == BatchStatus.draft:
        if not batch.safety_confirmed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Food safety confirmation is required before publishing",
            )
        now = utcnow()
        config = engine_repo.get_or_create_engine_config(db)
        batch.status = BatchStatus.open
        batch.request_window_ends_at = min(
            now + timedelta(minutes=config.request_window_minutes), batch.pickup_end
        )
        published = True

    log_audit(
        db,
        action="batch.published" if published else "batch.updated",
        target_type="food_batch",
        target_id=batch.id,
        actor=user,
        reason="Provider updated batch details",
    )
    db.commit()
    db.refresh(batch)
    if published:
        realtime_hub.publish_sync(
            "batch.created", {"batch_id": batch.id, "status": batch.status.value}
        )
    return _serialize_provider_batch(db, batch)


def provider_cancel_batch(
    db: Session, user: User, batch_id: int, payload: ProviderBatchCancelRequest | None = None
) -> ProviderBatchResponse:
    provider = _require_provider_profile(db, user)
    batch = _require_owned_batch(db, batch_id, provider)
    if batch.status in (BatchStatus.completed, BatchStatus.cancelled):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel a batch in status '{batch.status.value}'",
        )
    reason = (payload.reason if payload else "Cancelled by provider").strip()
    active_allocs = allocation_repo.list_allocations_for_batch(db, batch.id, active_only=True)
    for alloc in active_allocs:
        if alloc.status != AllocationStatus.collected:
            alloc.status = AllocationStatus.cancelled
            alloc.failure_reason = reason
            # Provider-side cancellation must never penalize takers.
            alloc.avoidable_taker_failure = False
            taker = user_repo.get_taker_by_id(db, alloc.taker_id)
            if taker is not None:
                create_notification(
                    db,
                    user_id=taker.user_id,
                    title="Batch Cancelled by Provider",
                    body=f"'{batch.title}' was cancelled. Your reliability score is unaffected.",
                    notif_type="batch_cancelled",
                )
    batch.status = BatchStatus.cancelled
    log_audit(
        db,
        action="batch.cancelled",
        target_type="food_batch",
        target_id=batch.id,
        actor=user,
        reason=reason,
    )
    db.commit()
    db.refresh(batch)
    realtime_hub.publish_sync(
        "allocation.updated", {"batch_id": batch.id, "status": batch.status.value}
    )
    return _serialize_provider_batch(db, batch)


def provider_list_allocations(
    db: Session, user: User, *, status_filter: str | None = None
) -> list[ProviderAllocationListItem]:
    provider = _require_provider_profile(db, user)
    batches = batch_repo.list_batches_by_provider(db, provider.id)
    want = status_filter.strip().lower() if status_filter and status_filter.lower() != "all" else None
    items: list[ProviderAllocationListItem] = []
    for batch in batches:
        # Strict privacy rule: hide allocated taker info while batch is open.
        if batch.status == BatchStatus.open:
            continue
        for alloc in allocation_repo.list_allocations_for_batch(db, batch.id):
            if want and alloc.status.value != want:
                continue
            taker = user_repo.get_taker_by_id(db, alloc.taker_id)
            is_rated = (
                engine_repo.get_feedback_by_allocation_and_author(db, alloc.id, user.id)
                is not None
            )
            items.append(
                ProviderAllocationListItem(
                    id=alloc.id,
                    batch_id=batch.id,
                    batch_title=batch.title,
                    taker_name=taker.organization_name if taker else "Assigned Organization",
                    taker_type=taker.taker_type.value if taker else "",
                    taker_address=taker.address if taker else "",
                    taker_phone=taker.contact_phone if taker else "",
                    allocated_meals=alloc.allocated_meals,
                    collected_meals=alloc.collected_meals,
                    status=alloc.status,
                    eta_minutes=round(alloc.eta_minutes or 0.0, 1),
                    distance_km=round(alloc.distance_km or 0.0, 2),
                    confirm_expires_at=alloc.confirm_expires_at,
                    collected_at=alloc.collected_at,
                    is_rated=is_rated,
                )
            )
    return items


def provider_get_receipt(
    db: Session, user: User, allocation_id: int
) -> ProviderReceiptResponse:
    provider = _require_provider_profile(db, user)
    alloc, batch = _require_owned_allocation(db, allocation_id, provider)
    taker = user_repo.get_taker_by_id(db, alloc.taker_id)
    collected = alloc.collected_meals or 0
    return ProviderReceiptResponse(
        receipt_no=f"FF-{batch.id:04d}-{alloc.id:04d}",
        batch_id=batch.id,
        batch_title=batch.title,
        provider_name=provider.organization_name,
        taker_name=taker.organization_name if taker else "",
        allocated_meals=alloc.allocated_meals,
        collected_meals=collected,
        distributed_meals=alloc.distributed_meals if alloc.distributed_meals is not None else collected,
        otp_verified=alloc.status == AllocationStatus.collected,
        collected_at=alloc.collected_at,
    )


def provider_get_profile(db: Session, user: User) -> ProviderProfileDetail:
    p = _require_provider_profile(db, user)
    return ProviderProfileDetail(
        organization_name=p.organization_name,
        provider_type=p.provider_type,
        contact_phone=p.contact_phone,
        contact_person=user.full_name,
        address=p.address,
        latitude=p.latitude,
        longitude=p.longitude,
    )


def provider_update_profile(
    db: Session, user: User, payload: ProviderProfileUpdateRequest
) -> ProviderProfileDetail:
    p = _require_provider_profile(db, user)
    if payload.organization_name is not None:
        p.organization_name = payload.organization_name.strip()
    if payload.provider_type is not None:
        p.provider_type = payload.provider_type
    if payload.contact_phone is not None:
        p.contact_phone = payload.contact_phone.strip()
    if payload.address is not None:
        p.address = payload.address.strip()
    if payload.latitude is not None:
        p.latitude = payload.latitude
    if payload.longitude is not None:
        p.longitude = payload.longitude
    db.commit()
    db.refresh(p)
    return provider_get_profile(db, user)


async def provider_upload_image(file: UploadFile) -> ImageUploadResponse:
    ext = ALLOWED_IMAGE_TYPES.get((file.content_type or "").lower())
    if ext is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PNG, JPEG, and WebP images are supported",
        )
    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file")
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image must be 5 MB or smaller",
        )
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid4().hex}{ext}"
    (UPLOADS_DIR / filename).write_bytes(content)
    return ImageUploadResponse(url=f"/uploads/{filename}")
