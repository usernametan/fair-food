"""Persistent database notifications service with optional external delivery hook."""

from __future__ import annotations

from collections.abc import Callable
import logging

from sqlalchemy.orm import Session

from dtos.auth_dtos import (
    MessageResponse,
    NotificationResponse,
    SupportTicketCreate,
    SupportTicketResponse,
)
from models import Notification, SupportTicket, User
from repo import engine_repo

logger = logging.getLogger("fairfood.notifications")

ExternalNotificationHook = Callable[[Notification], None]
_external_hook: ExternalNotificationHook | None = None


def set_external_notification_hook(hook: ExternalNotificationHook | None) -> None:
    """Register an optional hook (e.g. email/SMS sender) triggered on notification creation."""
    global _external_hook
    _external_hook = hook


def create_notification(
    db: Session,
    *,
    user_id: int,
    title: str,
    body: str,
    notif_type: str = "info",
) -> Notification:
    notification = engine_repo.create_notification_row(
        db,
        Notification(
            user_id=user_id,
            title=title,
            body=body,
            type=notif_type,
            is_read=False,
        ),
    )
    if _external_hook is not None:
        try:
            _external_hook(notification)
        except Exception:
            logger.exception("External notification hook failed for notification %s", notification.id)
    return notification


def list_user_notifications(db: Session, user: User) -> list[NotificationResponse]:
    rows = engine_repo.list_notifications_for_user(db, user.id)
    return [NotificationResponse.model_validate(n) for n in rows]


def mark_all_read(db: Session, user: User) -> MessageResponse:
    count = engine_repo.mark_all_notifications_read(db, user.id)
    db.commit()
    return MessageResponse(message="All notifications marked as read", updated_count=count)


def create_support_ticket(
    db: Session, user: User, payload: SupportTicketCreate
) -> SupportTicketResponse:
    ticket = engine_repo.create_support_ticket_row(
        db,
        SupportTicket(
            user_id=user.id,
            role=user.role.value,
            subject=payload.subject.strip(),
            category=payload.category.strip().lower() or "general",
            message=payload.message.strip(),
            status="open",
        ),
    )
    db.commit()
    db.refresh(ticket)
    return SupportTicketResponse.model_validate(ticket)
