"""Database queries for allocations, active meal sums, and confirmation expiries."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from database import with_row_lock
from models import Allocation, AllocationStatus

ACTIVE_ALLOCATION_STATUSES = (
    AllocationStatus.awaiting_confirmation,
    AllocationStatus.confirmed,
    AllocationStatus.collected,
)

RESERVED_ALLOCATION_STATUSES = (
    AllocationStatus.awaiting_confirmation,
    AllocationStatus.confirmed,
)

BLOCKED_ROLLOVER_STATUSES = (
    AllocationStatus.declined,
    AllocationStatus.expired,
    AllocationStatus.no_show,
    AllocationStatus.awaiting_confirmation,
    AllocationStatus.confirmed,
    AllocationStatus.collected,
)


def get_allocation_by_id(
    db: Session, allocation_id: int, *, for_update: bool = False
) -> Allocation | None:
    stmt = select(Allocation).where(Allocation.id == allocation_id)
    if for_update:
        stmt = with_row_lock(stmt, db)
    return db.scalar(stmt)


def list_all_allocations(db: Session) -> list[Allocation]:
    return list(db.scalars(select(Allocation)).all())


def list_allocations_for_batch(
    db: Session, batch_id: int, *, active_only: bool = False
) -> list[Allocation]:
    stmt = select(Allocation).where(Allocation.batch_id == batch_id)
    if active_only:
        stmt = stmt.where(Allocation.status.in_(ACTIVE_ALLOCATION_STATUSES))
    stmt = stmt.order_by(Allocation.created_at.asc())
    return list(db.scalars(stmt).all())


def list_allocations_for_taker(db: Session, taker_id: int) -> list[Allocation]:
    return list(
        db.scalars(
            select(Allocation)
            .where(Allocation.taker_id == taker_id)
            .order_by(Allocation.created_at.desc())
        ).all()
    )


def list_active_taker_ids_for_batch(db: Session, batch_id: int) -> set[int]:
    return set(
        db.scalars(
            select(Allocation.taker_id).where(
                Allocation.batch_id == batch_id,
                Allocation.status.in_(ACTIVE_ALLOCATION_STATUSES),
            )
        ).all()
    )


def list_blocked_taker_ids_for_rollover(db: Session, batch_id: int) -> set[int]:
    return set(
        db.scalars(
            select(Allocation.taker_id).where(
                Allocation.batch_id == batch_id,
                Allocation.status.in_(BLOCKED_ROLLOVER_STATUSES),
            )
        ).all()
    )


def sum_taker_reserved_meals(db: Session, taker_id: int) -> int:
    total = db.scalar(
        select(func.coalesce(func.sum(Allocation.allocated_meals), 0)).where(
            Allocation.taker_id == taker_id,
            Allocation.status.in_(RESERVED_ALLOCATION_STATUSES),
        )
    )
    return int(total or 0)


def sum_active_allocated_meals(db: Session, batch_id: int) -> int:
    total = db.scalar(
        select(func.coalesce(func.sum(Allocation.allocated_meals), 0)).where(
            Allocation.batch_id == batch_id,
            Allocation.status.in_(ACTIVE_ALLOCATION_STATUSES),
        )
    )
    return int(total or 0)


def list_expired_confirmation_allocation_ids(db: Session, now: datetime) -> list[int]:
    return list(
        db.scalars(
            select(Allocation.id).where(
                Allocation.status == AllocationStatus.awaiting_confirmation,
                Allocation.confirm_expires_at.is_not(None),
                Allocation.confirm_expires_at <= now,
            )
        ).all()
    )


def create_allocation(db: Session, allocation: Allocation) -> Allocation:
    db.add(allocation)
    db.flush()
    return allocation
