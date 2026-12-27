"""Taker Portal business logic cleanly separated from FastAPI route controllers."""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from database import utcnow
from dtos.taker_dtos import TakerFeedItem
from models import TakerProfile, User
from repo import allocation_repo, batch_repo, engine_repo, user_repo
from service.eligibility import check_batch_compatibility_for_taker


def _require_taker_profile(db: Session, user: User) -> TakerProfile:
    profile = user_repo.get_taker_by_user_id(db, user.id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Taker profile not found"
        )
    return profile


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
