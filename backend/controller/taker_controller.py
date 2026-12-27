"""Taker Portal routes (/api/v1/taker) — delegates logic to taker_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from dtos.auth_dtos import NotificationResponse
from dtos.taker_dtos import TakerFeedItem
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


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[NotificationResponse]:
    return notifications.list_user_notifications(db, current_user)
