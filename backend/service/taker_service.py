"""Taker Portal business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from database import utcnow
from dtos.taker_dtos import (
    BatchRequestCreate,
    TakerActivityResponse,
    TakerAllocationItem,
    TakerFeedItem,
    TakerRequestItem,
)
from models import (
    Allocation,
    AllocationStatus,
    BatchRequest,
    BatchStatus,
    RequestStatus,
    TakerProfile,
    User,
)
from repo import allocation_repo, batch_repo, engine_repo, user_repo
from service.allocator import log_audit
from service.eligibility import check_batch_compatibility_for_taker
from service.fairness import record_fairness_delta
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


def taker_get_feed(db: Session, user: User) -> list[TakerFeedItem]:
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
