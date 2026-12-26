"""Background scheduler tick & asyncio loop (10-min window close & 5-min TTL expiry)."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import datetime
import logging

from sqlalchemy.orm import Session

from database import utcnow
from models import AllocationStatus, BatchStatus
from repo import allocation_repo, batch_repo
from service.allocator import allocate_batch_requests, log_audit, release_and_reallocate

logger = logging.getLogger("fairfood.scheduler")


def run_scheduler_tick(db: Session, now: datetime | None = None) -> dict[str, int]:
    """Close elapsed request windows, expire unconfirmed allocations, and expire old batches."""
    current_time = now or utcnow()
    batches_processed = 0
    allocations_expired = 0
    batches_expired = 0

    for batch_id in batch_repo.list_due_open_batch_ids(db, current_time):
        allocate_batch_requests(
            db,
            batch_id,
            reason="Automatic 10-minute request window close",
            now=current_time,
            commit=True,
        )
        batches_processed += 1

    for alloc_id in allocation_repo.list_expired_confirmation_allocation_ids(db, current_time):
        release_and_reallocate(
            db,
            alloc_id,
            new_status=AllocationStatus.expired,
            reason="Confirmation TTL expired",
            avoidable_failure=True,
            now=current_time,
            commit=True,
        )
        allocations_expired += 1

    for batch in batch_repo.list_past_pickup_batches(db, current_time):
        if allocation_repo.sum_active_allocated_meals(db, batch.id) == 0:
            batch.status = BatchStatus.expired
            log_audit(
                db,
                action="batch.expired",
                target_type="food_batch",
                target_id=batch.id,
                reason="Pickup window ended without active allocations",
            )
            batches_expired += 1
    if batches_expired > 0:
        db.commit()

    return {
        "batches_processed": batches_processed,
        "allocations_expired": allocations_expired,
        "batches_expired": batches_expired,
    }


async def scheduler_loop(
    session_factory: Callable[[], Session],
    interval_seconds: float,
    stop_event: asyncio.Event,
) -> None:
    """In-process asyncio loop executing run_scheduler_tick periodically."""
    while not stop_event.is_set():
        try:
            with session_factory() as db:
                run_scheduler_tick(db)
        except Exception:
            logger.exception("Error during scheduler tick")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval_seconds)
        except asyncio.TimeoutError:
            continue
