"""Database queries for food batches and batch requests."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from database import with_row_lock
from models import BatchRequest, BatchStatus, FoodBatch, RequestStatus


def get_batch_by_id(db: Session, batch_id: int, *, for_update: bool = False) -> FoodBatch | None:
    stmt = select(FoodBatch).where(FoodBatch.id == batch_id)
    if for_update:
        stmt = with_row_lock(stmt, db)
    return db.scalar(stmt)


def list_batches_by_provider(db: Session, provider_id: int) -> list[FoodBatch]:
    return list(
        db.scalars(
            select(FoodBatch)
            .where(FoodBatch.provider_id == provider_id)
            .order_by(FoodBatch.created_at.desc())
        ).all()
    )


def list_all_batches(db: Session) -> list[FoodBatch]:
    return list(db.scalars(select(FoodBatch).order_by(FoodBatch.created_at.desc())).all())


def list_open_live_batches(db: Session, now: datetime) -> list[FoodBatch]:
    return list(
        db.scalars(
            select(FoodBatch)
            .where(
                FoodBatch.status == BatchStatus.open,
                FoodBatch.safety_confirmed.is_(True),
                FoodBatch.remaining_quantity > 0,
                FoodBatch.pickup_end > now,
                FoodBatch.request_window_ends_at > now,
            )
            .order_by(FoodBatch.request_window_ends_at.asc())
        ).all()
    )


def list_due_open_batch_ids(db: Session, now: datetime) -> list[int]:
    return list(
        db.scalars(
            select(FoodBatch.id).where(
                FoodBatch.status == BatchStatus.open,
                FoodBatch.auto_allocate_paused.is_(False),
                FoodBatch.request_window_ends_at <= now,
            )
        ).all()
    )


def list_past_pickup_batches(db: Session, now: datetime) -> list[FoodBatch]:
    return list(
        db.scalars(
            select(FoodBatch).where(
                FoodBatch.status.in_((BatchStatus.open, BatchStatus.unallocated)),
                FoodBatch.pickup_end <= now,
            )
        ).all()
    )


def count_batches(db: Session) -> int:
    return int(db.scalar(select(func.count(FoodBatch.id))) or 0)


def create_batch(db: Session, batch: FoodBatch) -> FoodBatch:
    db.add(batch)
    db.flush()
    return batch


def get_request_by_id(db: Session, request_id: int) -> BatchRequest | None:
    return db.get(BatchRequest, request_id)


def get_request_by_batch_and_taker(
    db: Session, batch_id: int, taker_id: int
) -> BatchRequest | None:
    return db.scalar(
        select(BatchRequest).where(
            BatchRequest.batch_id == batch_id,
            BatchRequest.taker_id == taker_id,
        )
    )


def count_requests_for_batch(db: Session, batch_id: int) -> int:
    return int(
        db.scalar(select(func.count(BatchRequest.id)).where(BatchRequest.batch_id == batch_id))
        or 0
    )


def list_requests_for_batch(
    db: Session, batch_id: int, *, status: RequestStatus | None = None
) -> list[BatchRequest]:
    stmt = select(BatchRequest).where(BatchRequest.batch_id == batch_id)
    if status is not None:
        stmt = stmt.where(BatchRequest.status == status)
    stmt = stmt.order_by(BatchRequest.created_at.asc(), BatchRequest.id.asc())
    return list(db.scalars(stmt).all())


def list_requests_for_taker(db: Session, taker_id: int) -> list[BatchRequest]:
    return list(
        db.scalars(
            select(BatchRequest)
            .where(BatchRequest.taker_id == taker_id)
            .order_by(BatchRequest.created_at.desc())
        ).all()
    )


def create_batch_request(db: Session, req: BatchRequest) -> BatchRequest:
    db.add(req)
    db.flush()
    return req
