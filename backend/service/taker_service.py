"""Taker Portal business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from collections import defaultdict
import csv
from datetime import timedelta
import io

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import utcnow
from dtos.auth_dtos import FeedbackResponse
from dtos.taker_dtos import (
    BatchRequestCreate,
    CoordinatorAssignRequest,
    DeclineRequest,
    TakerActivityResponse,
    TakerAllocationItem,
    TakerBatchDetailResponse,
    TakerBatchMyReqSummary,
    TakerCategoryPoint,
    TakerDashboardActiveRequest,
    TakerDashboardActivityItem,
    TakerDashboardKpis,
    TakerDashboardMyReq,
    TakerDashboardNearbyBatch,
    TakerDashboardResponse,
    TakerDashboardUpcomingPickup,
    TakerFeedItem,
    TakerFeedbackHistoryItem,
    TakerFeedbackRequest,
    TakerHistoryItem,
    TakerInsightsResponse,
    TakerMonthlyPoint,
    TakerPickupListItem,
    TakerProfileDetail,
    TakerProfileUpdateRequest,
    TakerProviderPoint,
    TakerRequestItem,
    TakerRequestListItem,
    TeamMemberCreateRequest,
    TeamMemberResponse,
)
from models import (
    Allocation,
    AllocationStatus,
    BatchRequest,
    BatchStatus,
    Feedback,
    RequestStatus,
    TakerProfile,
    TeamMember,
    User,
)
from repo import allocation_repo, batch_repo, engine_repo, user_repo
from service.allocator import log_audit, release_and_reallocate
from service.eligibility import check_batch_compatibility_for_taker
from service.fairness import recalculate_provider_quality_score, record_fairness_delta
from service.notifications import create_notification
from service.realtime import realtime_hub


def _require_taker_profile(db: Session, user: User) -> TakerProfile:
    profile = user_repo.get_taker_by_user_id(db, user.id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Taker profile not found"
        )
    return profile


def _serialize_taker_allocation(db: Session, alloc: Allocation) -> TakerAllocationItem:
    batch = batch_repo.get_batch_by_id(db, alloc.batch_id)
    provider = (
        user_repo.get_provider_by_id(db, batch.provider_id) if batch is not None else None
    )

    # Strict privacy rule: pickup_code visible ONLY after confirming.
    visible_otp = (
        alloc.pickup_code
        if alloc.status in (AllocationStatus.confirmed, AllocationStatus.collected)
        else None
    )

    return TakerAllocationItem(
        id=alloc.id,
        batch_id=alloc.batch_id,
        batch_title=batch.title if batch else "",
        provider_organization=provider.organization_name if provider else "",
        provider_contact_phone=provider.contact_phone if provider else "",
        pickup_address=batch.pickup_address if batch else "",
        pickup_end=batch.pickup_end if batch else alloc.created_at,
        allocated_meals=alloc.allocated_meals,
        status=alloc.status,
        pickup_code=visible_otp,
        confirm_expires_at=alloc.confirm_expires_at,
        confirmed_at=alloc.confirmed_at,
        collected_at=alloc.collected_at,
        collected_meals=alloc.collected_meals,
        distributed_meals=alloc.distributed_meals,
        created_at=alloc.created_at,
    )


def taker_get_feed(
    db: Session,
    user: User,
    *,
    search: str | None = None,
    diet: str | None = None,
    category: str | None = None,
    sort: str = "ending_soon",
) -> list[TakerFeedItem]:
    taker = _require_taker_profile(db, user)
    config = engine_repo.get_or_create_engine_config(db)
    now = utcnow()
    reserved = allocation_repo.sum_taker_reserved_meals(db, taker.id)

    open_batches = batch_repo.list_open_live_batches(db, now)
    own_requests = {r.batch_id: r for r in batch_repo.list_requests_for_taker(db, taker.id)}

    feed: list[TakerFeedItem] = []
    for batch in open_batches:
        compatible, _, route, _ = check_batch_compatibility_for_taker(
            batch=batch,
            taker=taker,
            taker_user=user,
            currently_reserved_meals=reserved,
            config=config,
            now=now,
        )
        if not compatible:
            continue

        provider = user_repo.get_provider_by_id(db, batch.provider_id)
        if diet and diet.lower() != "all":
            want_diet = diet.strip().lower()
            if batch.dietary_type.value != want_diet:
                continue
        if category and category.lower() != "all":
            if batch.category.lower() != category.strip().lower():
                continue
        if search and search.strip():
            needle = search.strip().lower()
            prov_name = (provider.organization_name if provider else "").lower()
            if (
                needle not in batch.title.lower()
                and needle not in (batch.description or "").lower()
                and needle not in batch.category.lower()
                and needle not in prov_name
            ):
                continue

        own_req = own_requests.get(batch.id)
        feed.append(
            TakerFeedItem(
                batch_id=batch.id,
                title=batch.title,
                category=batch.category,
                dietary_type=batch.dietary_type,
                provider_organization=provider.organization_name if provider else "",
                pickup_address=batch.pickup_address,
                latitude=batch.latitude,
                longitude=batch.longitude,
                description=batch.description,
                handling_notes=batch.handling_notes,
                photo_url=batch.photo_url,
                total_quantity=batch.total_quantity,
                remaining_quantity=batch.remaining_quantity,
                prepared_at=batch.prepared_at,
                pickup_end=batch.pickup_end,
                request_window_ends_at=batch.request_window_ends_at,
                distance_km=route.distance_km,
                eta_minutes=route.eta_minutes,
                own_request_status=own_req.status if own_req else None,
                own_request_id=own_req.id if own_req else None,
                own_requested_meals=own_req.requested_meals if own_req else None,
            )
        )
    if sort == "nearest":
        feed.sort(key=lambda x: x.distance_km)
    elif sort == "highest_qty":
        feed.sort(key=lambda x: x.remaining_quantity, reverse=True)
    elif sort == "recent":
        feed.sort(key=lambda x: x.prepared_at, reverse=True)
    elif sort == "soonest":
        feed.sort(key=lambda x: x.pickup_end)
    else:
        feed.sort(key=lambda x: x.request_window_ends_at)
    return feed


def taker_create_request(
    db: Session, user: User, batch_id: int, payload: BatchRequestCreate
) -> TakerRequestItem:
    taker = _require_taker_profile(db, user)
    batch = batch_repo.get_batch_by_id(db, batch_id)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found"
        )

    now = utcnow()
    if batch.status != BatchStatus.open:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This batch is no longer accepting requests",
        )
    if batch.request_window_ends_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The request window for this batch has closed",
        )
    if batch.pickup_end <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The pickup window for this batch has expired",
        )

    if batch_repo.get_request_by_batch_and_taker(db, batch.id, taker.id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted a request for this batch",
        )

    config = engine_repo.get_or_create_engine_config(db)
    reserved = allocation_repo.sum_taker_reserved_meals(db, taker.id)
    compatible, reasons, _, _ = check_batch_compatibility_for_taker(
        batch=batch,
        taker=taker,
        taker_user=user,
        currently_reserved_meals=reserved,
        config=config,
        now=now,
    )
    if not compatible:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Not eligible for this batch: {', '.join(reasons)}",
        )

    needed_by = now + timedelta(hours=payload.needed_within_hours)
    req = batch_repo.create_batch_request(
        db,
        BatchRequest(
            batch_id=batch.id,
            taker_id=taker.id,
            requested_meals=payload.requested_meals,
            urgency_level=payload.urgency_level,
            needed_by=needed_by,
            notes=payload.notes,
            status=RequestStatus.pending,
        ),
    )

    record_fairness_delta(
        db,
        taker.id,
        meals_requested=payload.requested_meals,
        period_date=now.date(),
    )

    request_count = batch_repo.count_requests_for_batch(db, batch.id)
    log_audit(
        db,
        action="request.created",
        target_type="batch_request",
        target_id=req.id,
        actor=user,
        reason="Taker submitted request on open batch",
        details={"batch_id": batch.id, "requested_meals": req.requested_meals},
    )
    db.commit()
    db.refresh(req)

    realtime_hub.publish_sync(
        "request.created", {"batch_id": batch.id, "request_count": request_count}
    )
    return TakerRequestItem(
        id=req.id,
        batch_id=batch.id,
        batch_title=batch.title,
        batch_status=batch.status,
        requested_meals=req.requested_meals,
        urgency_level=req.urgency_level,
        needed_by=req.needed_by,
        notes=req.notes,
        status=req.status,
        created_at=req.created_at,
    )


def taker_get_activity(db: Session, user: User) -> TakerActivityResponse:
    taker = _require_taker_profile(db, user)

    reqs = batch_repo.list_requests_for_taker(db, taker.id)
    req_items: list[TakerRequestItem] = []
    for req in reqs:
        batch = batch_repo.get_batch_by_id(db, req.batch_id)
        req_items.append(
            TakerRequestItem(
                id=req.id,
                batch_id=req.batch_id,
                batch_title=batch.title if batch else "",
                batch_status=batch.status if batch else BatchStatus.expired,
                requested_meals=req.requested_meals,
                urgency_level=req.urgency_level,
                needed_by=req.needed_by,
                notes=req.notes,
                status=req.status,
                created_at=req.created_at,
            )
        )

    allocs = allocation_repo.list_allocations_for_taker(db, taker.id)
    return TakerActivityResponse(
        requests=req_items,
        allocations=[_serialize_taker_allocation(db, a) for a in allocs],
    )


def taker_confirm_allocation(
    db: Session, user: User, allocation_id: int
) -> TakerAllocationItem:
    taker = _require_taker_profile(db, user)
    allocation = allocation_repo.get_allocation_by_id(db, allocation_id, for_update=True)
    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Allocation not found"
        )
    if allocation.taker_id != taker.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Allocation does not belong to your organization",
        )
    if allocation.status != AllocationStatus.awaiting_confirmation:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot confirm allocation in status '{allocation.status.value}'",
        )

    now = utcnow()
    if allocation.confirm_expires_at is not None and allocation.confirm_expires_at <= now:
        release_and_reallocate(
            db,
            allocation.id,
            new_status=AllocationStatus.expired,
            reason="Confirmation TTL expired before confirmation",
            avoidable_failure=True,
            now=now,
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Confirmation window has expired and meals have been released",
        )

    allocation.status = AllocationStatus.confirmed
    allocation.confirmed_at = now
    record_fairness_delta(
        db,
        taker.id,
        meals_confirmed=allocation.allocated_meals,
        period_date=now.date(),
    )

    batch = batch_repo.get_batch_by_id(db, allocation.batch_id)
    if batch is not None:
        provider = user_repo.get_provider_by_id(db, batch.provider_id)
        if provider is not None:
            create_notification(
                db,
                user_id=provider.user_id,
                title="Pickup Confirmed",
                body=(
                    f"{taker.organization_name} confirmed pickup of "
                    f"{allocation.allocated_meals} meals for '{batch.title}'."
                ),
                notif_type="allocation_confirmed",
            )

    log_audit(
        db,
        action="allocation.confirmed",
        target_type="allocation",
        target_id=allocation.id,
        actor=user,
        reason="Taker confirmed pickup within TTL",
        details={
            "batch_id": allocation.batch_id,
            "allocated_meals": allocation.allocated_meals,
        },
    )
    db.commit()
    db.refresh(allocation)

    realtime_hub.publish_sync(
        "allocation.updated",
        {
            "batch_id": allocation.batch_id,
            "allocation_id": allocation.id,
            "status": allocation.status.value,
        },
    )
    return _serialize_taker_allocation(db, allocation)


def taker_decline_allocation(
    db: Session, user: User, allocation_id: int, payload: DeclineRequest | None
) -> TakerAllocationItem:
    taker = _require_taker_profile(db, user)
    allocation = allocation_repo.get_allocation_by_id(db, allocation_id, for_update=True)
    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Allocation not found"
        )
    if allocation.taker_id != taker.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Allocation does not belong to your organization",
        )
    if allocation.status not in (
        AllocationStatus.awaiting_confirmation,
        AllocationStatus.confirmed,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot decline allocation in status '{allocation.status.value}'",
        )

    reason = (
        payload.reason if payload and payload.reason else "Taker declined allocation"
    )
    release_and_reallocate(
        db,
        allocation.id,
        new_status=AllocationStatus.declined,
        reason=reason,
        avoidable_failure=False,
        actor=user,
        commit=True,
    )
    db.refresh(allocation)
    return _serialize_taker_allocation(db, allocation)


def taker_submit_feedback(
    db: Session, user: User, allocation_id: int, payload: TakerFeedbackRequest
) -> FeedbackResponse:
    taker = _require_taker_profile(db, user)
    allocation = allocation_repo.get_allocation_by_id(db, allocation_id)
    if allocation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Allocation not found"
        )
    if allocation.taker_id != taker.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Allocation does not belong to your organization",
        )
    if allocation.status != AllocationStatus.collected:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Food feedback can only be submitted after pickup is completed",
        )

    if (
        engine_repo.get_feedback_by_allocation_and_author(db, allocation.id, user.id)
        is not None
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Feedback has already been submitted for this allocation",
        )

    fb = engine_repo.create_feedback(
        db,
        Feedback(
            allocation_id=allocation.id,
            author_id=user.id,
            target_role="provider",
            freshness_rating=payload.freshness_rating,
            quality_rating=payload.quality_rating,
            packaging_rating=payload.packaging_rating,
            accuracy_rating=payload.accuracy_rating,
            comment=payload.comment,
            issue_reported=payload.issue_reported,
        ),
    )

    batch = batch_repo.get_batch_by_id(db, allocation.batch_id)
    if batch is not None:
        provider = user_repo.get_provider_by_id(db, batch.provider_id)
        if provider is not None:
            recalculate_provider_quality_score(db, provider)

    log_audit(
        db,
        action="feedback.taker_submitted",
        target_type="allocation",
        target_id=allocation.id,
        actor=user,
        reason="Taker rated food quality",
        details={"issue_reported": payload.issue_reported},
    )
    db.commit()
    db.refresh(fb)
    return FeedbackResponse.model_validate(fb)


def taker_get_dashboard(db: Session, user: User) -> TakerDashboardResponse:
    taker = _require_taker_profile(db, user)
    allocs = allocation_repo.list_allocations_for_taker(db, taker.id)
    reqs = batch_repo.list_requests_for_taker(db, taker.id)
    notifs = engine_repo.list_notifications_for_user(db, user.id, limit=10)
    feed = taker_get_feed(db, user)

    collected = [a for a in allocs if a.status == AllocationStatus.collected]
    upcoming = [
        a
        for a in allocs
        if a.status in (AllocationStatus.awaiting_confirmation, AllocationStatus.confirmed)
    ]
    active_reqs = [r for r in reqs if r.status == RequestStatus.pending]

    nearby_batches = [
        TakerDashboardNearbyBatch(
            id=f.batch_id,
            title=f.title,
            provider_name=f.provider_organization,
            category=f.category,
            dietary_type=f.dietary_type,
            remaining_quantity=f.remaining_quantity,
            distance_km=f.distance_km,
            eta_minutes=f.eta_minutes,
            photo_url=f.photo_url,
            request_window_ends_at=f.request_window_ends_at,
            my_request=TakerDashboardMyReq(status=f.own_request_status)
            if f.own_request_status
            else None,
        )
        for f in feed[:6]
    ]

    upcoming_pickups: list[TakerDashboardUpcomingPickup] = []
    for a in upcoming[:6]:
        batch = batch_repo.get_batch_by_id(db, a.batch_id)
        prov = user_repo.get_provider_by_id(db, batch.provider_id) if batch else None
        upcoming_pickups.append(
            TakerDashboardUpcomingPickup(
                id=a.id,
                batch_title=batch.title if batch else "",
                provider_name=prov.organization_name if prov else "",
                allocated_meals=a.allocated_meals,
                status=a.status,
                pickup_end=batch.pickup_end if batch else a.created_at,
                confirm_expires_at=a.confirm_expires_at,
            )
        )

    active_req_items: list[TakerDashboardActiveRequest] = []
    for r in active_reqs[:6]:
        batch = batch_repo.get_batch_by_id(db, r.batch_id)
        prov = user_repo.get_provider_by_id(db, batch.provider_id) if batch else None
        active_req_items.append(
            TakerDashboardActiveRequest(
                id=r.id,
                batch_id=r.batch_id,
                batch_title=batch.title if batch else "",
                batch_photo_url=batch.photo_url if batch else None,
                provider_name=prov.organization_name if prov else "",
                requested_meals=r.requested_meals,
                status=r.status,
                request_window_ends_at=batch.request_window_ends_at if batch else r.created_at,
            )
        )

    recent_activity = [
        TakerDashboardActivityItem(
            id=n.id, title=n.title, body=n.body, created_at=n.created_at
        )
        for n in notifs[:8]
    ]

    return TakerDashboardResponse(
        organization_name=taker.organization_name,
        kpis=TakerDashboardKpis(
            total_meals_collected=sum(a.collected_meals or a.allocated_meals for a in collected),
            active_requests=len(active_reqs),
            upcoming_pickups=len(upcoming),
            successful_collections=len(collected),
            unread_notifications=sum(1 for n in notifs if not n.is_read),
        ),
        nearby_batches=nearby_batches,
        upcoming_pickups=upcoming_pickups,
        active_requests=active_req_items,
        recent_activity=recent_activity,
    )


def taker_get_insights(db: Session, user: User) -> TakerInsightsResponse:
    taker = _require_taker_profile(db, user)
    allocs = allocation_repo.list_allocations_for_taker(db, taker.id)
    collected = [a for a in allocs if a.status == AllocationStatus.collected]
    monthly: dict[str, int] = defaultdict(int)
    by_cat: dict[str, int] = defaultdict(int)
    by_prov: dict[str, int] = defaultdict(int)
    prov_ids: set[int] = set()

    for a in collected:
        meals = a.collected_meals or a.allocated_meals
        ts = a.collected_at or a.created_at
        monthly[ts.strftime("%b %Y")] += meals
        batch = batch_repo.get_batch_by_id(db, a.batch_id)
        if batch is not None:
            by_cat[batch.category.replace("_", " ").title()] += meals
            prov_ids.add(batch.provider_id)
            prov = user_repo.get_provider_by_id(db, batch.provider_id)
            by_prov[prov.organization_name if prov else "Provider"] += meals

    if not monthly:
        monthly[utcnow().strftime("%b %Y")] = 0

    total_meals = sum(a.collected_meals or a.allocated_meals for a in collected)
    avg_meals = round(total_meals / len(collected), 1) if collected else 0.0

    return TakerInsightsResponse(
        total_meals_collected=total_meals,
        successful_collections=len(collected),
        avg_meals_per_pickup=avg_meals,
        providers_collected_from=len(prov_ids),
        monthly_trend=[TakerMonthlyPoint(month=m, meals=v) for m, v in monthly.items()],
        category_distribution=[TakerCategoryPoint(category=k, meals=v) for k, v in by_cat.items()],
        provider_summary=[TakerProviderPoint(provider=k, meals=v) for k, v in by_prov.items()],
    )


def taker_get_history(
    db: Session,
    user: User,
    *,
    search: str | None = None,
    status_filter: str | None = None,
) -> list[TakerHistoryItem]:
    taker = _require_taker_profile(db, user)
    allocs = allocation_repo.list_allocations_for_taker(db, taker.id)
    want = status_filter.strip().lower() if status_filter and status_filter.lower() != "all" else None
    needle = search.strip().lower() if search and search.strip() else None

    rows: list[TakerHistoryItem] = []
    for a in allocs:
        if want and a.status.value != want:
            continue
        batch = batch_repo.get_batch_by_id(db, a.batch_id)
        prov = user_repo.get_provider_by_id(db, batch.provider_id) if batch else None
        title = batch.title if batch else ""
        prov_name = prov.organization_name if prov else ""
        if needle and needle not in title.lower() and needle not in prov_name.lower():
            continue
        rows.append(
            TakerHistoryItem(
                id=a.id,
                batch_title=title,
                batch_photo_url=batch.photo_url if batch else None,
                provider_name=prov_name,
                allocated_meals=a.allocated_meals,
                collected_meals=a.collected_meals,
                status=a.status,
                collected_at=a.collected_at,
                created_at=a.created_at,
            )
        )
    return rows


def taker_export_history_csv(db: Session, user: User) -> str:
    rows = taker_get_history(db, user)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Allocation ID", "Food", "Provider", "Allocated", "Collected", "Status", "Collected At", "Created At"]
    )
    for r in rows:
        writer.writerow(
            [
                r.id,
                r.batch_title,
                r.provider_name,
                r.allocated_meals,
                r.collected_meals if r.collected_meals is not None else "",
                r.status.value,
                r.collected_at.isoformat() if r.collected_at else "",
                r.created_at.isoformat(),
            ]
        )
    return buf.getvalue()


def taker_list_feedback(db: Session, user: User) -> list[TakerFeedbackHistoryItem]:
    _require_taker_profile(db, user)
    rows = engine_repo.list_feedback_by_author(db, user.id)
    out: list[TakerFeedbackHistoryItem] = []
    for fb in rows:
        alloc = allocation_repo.get_allocation_by_id(db, fb.allocation_id)
        batch = batch_repo.get_batch_by_id(db, alloc.batch_id) if alloc else None
        prov = user_repo.get_provider_by_id(db, batch.provider_id) if batch else None
        out.append(
            TakerFeedbackHistoryItem(
                id=fb.id,
                batch_title=batch.title if batch else "",
                provider_name=prov.organization_name if prov else "",
                freshness_rating=fb.freshness_rating or 0,
                quality_rating=fb.quality_rating or 0,
                packaging_rating=fb.packaging_rating or 0,
                accuracy_rating=fb.accuracy_rating or 0,
                comment=fb.comment or "",
                issue_reported=fb.issue_reported,
            )
        )
    return out


def taker_get_batch_detail(
    db: Session, user: User, batch_id: int
) -> TakerBatchDetailResponse:
    taker = _require_taker_profile(db, user)
    batch = batch_repo.get_batch_by_id(db, batch_id)
    if batch is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Food batch not found")

    config = engine_repo.get_or_create_engine_config(db)
    now = utcnow()
    reserved = allocation_repo.sum_taker_reserved_meals(db, taker.id)
    compatible, reason, route, _ = check_batch_compatibility_for_taker(
        batch=batch,
        taker=taker,
        taker_user=user,
        currently_reserved_meals=reserved,
        config=config,
        now=now,
    )
    own_req = batch_repo.get_request_by_batch_and_taker(db, batch.id, taker.id)
    if not compatible and own_req is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=reason or "This batch is not eligible for your organization",
        )
    provider = user_repo.get_provider_by_id(db, batch.provider_id)
    remaining_cap = max(0, taker.max_capacity_meals - reserved)
    max_req = max(0, min(batch.remaining_quantity, remaining_cap))
    return TakerBatchDetailResponse(
        id=batch.id,
        title=batch.title,
        provider_name=provider.organization_name if provider else "",
        provider_verified=True,
        provider_phone=provider.contact_phone if provider else "",
        category=batch.category,
        dietary_type=batch.dietary_type,
        remaining_quantity=batch.remaining_quantity,
        remaining_capacity=remaining_cap,
        max_requestable=max_req,
        pickup_address=batch.pickup_address,
        pickup_instructions="",
        description=batch.description or "",
        handling_notes=batch.handling_notes or "",
        photo_url=batch.photo_url,
        pickup_end=batch.pickup_end,
        request_window_ends_at=batch.request_window_ends_at,
        distance_km=route.distance_km if route else 0.0,
        eta_minutes=route.eta_minutes if route else 0.0,
        status=batch.status,
        my_request=(
            TakerBatchMyReqSummary(
                requested_meals=own_req.requested_meals,
                urgency_level=own_req.urgency_level,
                status=own_req.status,
            )
            if own_req is not None
            else None
        ),
    )


def taker_list_requests(
    db: Session, user: User, *, status_filter: str | None = None
) -> list[TakerRequestListItem]:
    taker = _require_taker_profile(db, user)
    reqs = batch_repo.list_requests_for_taker(db, taker.id)
    allocs_by_req = {
        a.request_id: a
        for a in allocation_repo.list_allocations_for_taker(db, taker.id)
        if a.request_id is not None
    }
    want = status_filter.strip().lower() if status_filter and status_filter.lower() != "all" else None
    out: list[TakerRequestListItem] = []
    for r in reqs:
        alloc = allocs_by_req.get(r.id)
        effective_status = alloc.status.value if alloc is not None else r.status.value
        if want and effective_status != want and r.status.value != want:
            continue
        batch = batch_repo.get_batch_by_id(db, r.batch_id)
        prov = user_repo.get_provider_by_id(db, batch.provider_id) if batch else None
        out.append(
            TakerRequestListItem(
                id=r.id,
                batch_id=r.batch_id,
                batch_title=batch.title if batch else "",
                batch_photo_url=batch.photo_url if batch else None,
                provider_name=prov.organization_name if prov else "",
                requested_meals=r.requested_meals,
                allocated_meals=alloc.allocated_meals if alloc else None,
                urgency_level=r.urgency_level,
                notes=r.notes or "",
                status=effective_status,
                allocation_id=alloc.id if alloc else None,
                confirm_expires_at=alloc.confirm_expires_at if alloc else None,
                created_at=r.created_at,
            )
        )
    return out


def taker_list_pickups(
    db: Session, user: User, *, status_filter: str | None = None
) -> list[TakerPickupListItem]:
    taker = _require_taker_profile(db, user)
    allocs = allocation_repo.list_allocations_for_taker(db, taker.id)
    want = status_filter.strip().lower() if status_filter and status_filter.lower() != "all" else None
    items: list[TakerPickupListItem] = []
    for a in allocs:
        if want and a.status.value != want:
            continue
        batch = batch_repo.get_batch_by_id(db, a.batch_id)
        prov = user_repo.get_provider_by_id(db, batch.provider_id) if batch else None
        # Strict privacy rule: reveal pickup_code ONLY after confirming.
        visible_otp = (
            a.pickup_code
            if a.status in (AllocationStatus.confirmed, AllocationStatus.collected)
            else None
        )
        is_rated = (
            engine_repo.get_feedback_by_allocation_and_author(db, a.id, user.id) is not None
        )
        items.append(
            TakerPickupListItem(
                id=a.id,
                batch_id=a.batch_id,
                batch_title=batch.title if batch else "",
                batch_category=batch.category if batch else "cooked_meals",
                batch_photo_url=batch.photo_url if batch else None,
                provider_name=prov.organization_name if prov else "",
                provider_phone=prov.contact_phone if prov else "",
                pickup_address=batch.pickup_address if batch else "",
                pickup_instructions="",
                pickup_lat=batch.latitude if batch else 0.0,
                pickup_lng=batch.longitude if batch else 0.0,
                allocated_meals=a.allocated_meals,
                collected_meals=a.collected_meals,
                pickup_code=visible_otp,
                status=a.status,
                confirm_expires_at=a.confirm_expires_at,
                distance_km=round(a.distance_km or 0.0, 2),
                eta_minutes=round(a.eta_minutes or 0.0, 1),
                assigned_coordinator=a.assigned_coordinator,
                is_rated=is_rated,
            )
        )
    return items


def taker_get_profile(db: Session, user: User) -> TakerProfileDetail:
    t = _require_taker_profile(db, user)
    return TakerProfileDetail(
        organization_name=t.organization_name,
        taker_type=t.taker_type,
        contact_person=user.full_name,
        contact_phone=t.contact_phone,
        address=t.address,
        latitude=t.latitude,
        longitude=t.longitude,
        service_radius_km=t.service_radius_km,
        typical_beneficiaries=t.typical_beneficiaries,
        daily_meal_requirement=t.typical_beneficiaries,
        max_capacity_meals=t.max_capacity_meals,
        accepts_veg=t.accepts_veg,
        accepts_non_veg=t.accepts_non_veg,
        verification_status="verified" if t.is_verified else "pending",
    )


def taker_update_profile(
    db: Session, user: User, payload: TakerProfileUpdateRequest
) -> TakerProfileDetail:
    t = _require_taker_profile(db, user)
    new_veg = t.accepts_veg if payload.accepts_veg is None else payload.accepts_veg
    new_non_veg = t.accepts_non_veg if payload.accepts_non_veg is None else payload.accepts_non_veg
    if not (new_veg or new_non_veg):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Taker must accept at least one dietary type (veg or non_veg)",
        )
    if payload.organization_name is not None:
        t.organization_name = payload.organization_name.strip()
    if payload.taker_type is not None:
        t.taker_type = payload.taker_type
    if payload.contact_phone is not None:
        t.contact_phone = payload.contact_phone.strip()
    if payload.address is not None:
        t.address = payload.address.strip()
    if payload.latitude is not None:
        t.latitude = payload.latitude
    if payload.longitude is not None:
        t.longitude = payload.longitude
    if payload.service_radius_km is not None:
        t.service_radius_km = payload.service_radius_km
    if payload.typical_beneficiaries is not None:
        t.typical_beneficiaries = payload.typical_beneficiaries
    if payload.max_capacity_meals is not None:
        t.max_capacity_meals = payload.max_capacity_meals
    t.accepts_veg = new_veg
    t.accepts_non_veg = new_non_veg
    db.commit()
    db.refresh(t)
    return taker_get_profile(db, user)


def taker_list_team(db: Session, user: User) -> list[TeamMemberResponse]:
    taker = _require_taker_profile(db, user)
    rows = list(
        db.scalars(
            select(TeamMember)
            .where(TeamMember.taker_id == taker.id)
            .order_by(TeamMember.created_at.asc())
        ).all()
    )
    return [TeamMemberResponse.model_validate(m) for m in rows]


def taker_add_team_member(
    db: Session, user: User, payload: TeamMemberCreateRequest
) -> TeamMemberResponse:
    taker = _require_taker_profile(db, user)
    member = TeamMember(
        taker_id=taker.id,
        full_name=payload.full_name.strip(),
        email=payload.email.strip().lower(),
        phone=payload.phone.strip(),
        role=payload.role.strip() or "pickup_coordinator",
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return TeamMemberResponse.model_validate(member)


def taker_delete_team_member(db: Session, user: User, member_id: int) -> None:
    taker = _require_taker_profile(db, user)
    member = db.get(TeamMember, member_id)
    if member is None or member.taker_id != taker.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
    db.delete(member)
    db.commit()


def taker_assign_coordinator(
    db: Session, user: User, allocation_id: int, payload: CoordinatorAssignRequest
) -> TakerAllocationItem:
    taker = _require_taker_profile(db, user)
    alloc = allocation_repo.get_allocation_by_id(db, allocation_id, for_update=True)
    if alloc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Allocation not found")
    if alloc.taker_id != taker.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Allocation does not belong to your organization",
        )
    name = payload.coordinator_name.strip()
    alloc.assigned_coordinator = name or None
    db.commit()
    db.refresh(alloc)
    return _serialize_taker_allocation(db, alloc)
