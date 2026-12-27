"""Taker Portal routes (/api/v1/taker) — delegates logic to taker_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from database import get_db
from dtos.auth_dtos import FeedbackResponse, NotificationResponse
from dtos.taker_dtos import (
    BatchRequestCreate,
    DeclineRequest,
    TakerActivityResponse,
    TakerAllocationItem,
    TakerFeedItem,
    TakerFeedbackRequest,
    TakerRequestItem,
)
from models import User, UserRole
from security import require_roles
from service import notifications, taker_service

router = APIRouter(prefix="/api/v1/taker", tags=["taker"])


@router.get("/feed", response_model=list[TakerFeedItem])
def get_feed(
    search: str | None = Query(default=None),
    diet: str | None = Query(default=None),
    category: str | None = Query(default=None),
    sort: str = Query(default="ending_soon"),
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[TakerFeedItem]:
    return taker_service.taker_get_feed(
        db, current_user, search=search, diet=diet, category=category, sort=sort
    )


@router.post(
    "/batches/{batch_id}/request",
    response_model=TakerRequestItem,
    status_code=status.HTTP_201_CREATED,
)
def create_request(
    batch_id: int,
    payload: BatchRequestCreate,
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> TakerRequestItem:
    return taker_service.taker_create_request(db, current_user, batch_id, payload)


@router.get("/my-activity", response_model=TakerActivityResponse)
def get_my_activity(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> TakerActivityResponse:
    return taker_service.taker_get_activity(db, current_user)


@router.post("/allocations/{allocation_id}/confirm", response_model=TakerAllocationItem)
def confirm_allocation(
    allocation_id: int,
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> TakerAllocationItem:
    return taker_service.taker_confirm_allocation(db, current_user, allocation_id)


@router.post("/allocations/{allocation_id}/decline", response_model=TakerAllocationItem)
def decline_allocation(
    allocation_id: int,
    payload: DeclineRequest | None = None,
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> TakerAllocationItem:
    return taker_service.taker_decline_allocation(db, current_user, allocation_id, payload)


@router.post(
    "/allocations/{allocation_id}/feedback",
    response_model=FeedbackResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_feedback(
    allocation_id: int,
    payload: TakerFeedbackRequest,
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> FeedbackResponse:
    return taker_service.taker_submit_feedback(db, current_user, allocation_id, payload)


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[NotificationResponse]:
    return notifications.list_user_notifications(db, current_user)
