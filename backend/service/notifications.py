"""Persistent database notifications service with optional external delivery hook."""

from __future__ import annotations

from collections.abc import Callable
import logging

from sqlalchemy.orm import Session

from models import Notification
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
