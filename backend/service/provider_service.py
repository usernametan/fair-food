"""Provider Portal business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from database import utcnow
from dtos.provider_dtos import (
    BatchCreateRequest,
    ProviderAssignedAllocation,
    ProviderBatchResponse,
)
from models import Allocation, BatchStatus, FoodBatch, ProviderProfile, User
from repo import allocation_repo, batch_repo, engine_repo, user_repo
from service.allocator import log_audit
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
        assigned_allocations=assigned,
    )


def provider_list_batches(db: Session, user: User) -> list[ProviderBatchResponse]:
    provider = _require_provider_profile(db, user)
    batches = batch_repo.list_batches_by_provider(db, provider.id)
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
    window_end = now + timedelta(minutes=config.request_window_minutes)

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
