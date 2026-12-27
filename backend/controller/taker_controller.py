"""Taker Portal routes (/api/v1/taker) — delegates logic to taker_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from database import get_db
from dtos.auth_dtos import NotificationResponse
from dtos.taker_dtos import (
    BatchRequestCreate,
    TakerActivityResponse,
    TakerFeedItem,
    TakerRequestItem,
)
from models import User, UserRole
from security import require_roles
from service import notifications, taker_service

router = APIRouter(prefix="/api/v1/taker", tags=["taker"])


@router.get("/feed", response_model=list[TakerFeedItem])
def get_feed(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[TakerFeedItem]:
    return taker_service.taker_get_feed(db, current_user)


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


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[NotificationResponse]:
    return notifications.list_user_notifications(db, current_user)
