"""Database queries for engine_config, fairness_ledger, feedback, audit_logs, and notifications."""

from __future__ import annotations

from datetime import date

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from models import (
    Allocation,
    AuditLog,
    EngineConfig,
    FairnessLedger,
    Feedback,
    FoodBatch,
    Notification,
    SupportTicket,
)


def get_or_create_engine_config(db: Session) -> EngineConfig:
    config = db.get(EngineConfig, 1)
    if config is None:
        config = EngineConfig(id=1)
        db.add(config)
        db.flush()
    return config


def get_fairness_entry(
    db: Session, taker_id: int, period_date: date
) -> FairnessLedger | None:
    return db.scalar(
        select(FairnessLedger).where(
            FairnessLedger.taker_id == taker_id,
            FairnessLedger.period_date == period_date,
        )
    )


def create_fairness_entry(db: Session, entry: FairnessLedger) -> FairnessLedger:
    db.add(entry)
    db.flush()
    return entry


def list_fairness_entries_in_window(
    db: Session, taker_ids: list[int], start_date: date, end_date: date
) -> list[FairnessLedger]:
    if not taker_ids:
        return []
    return list(
        db.scalars(
            select(FairnessLedger).where(
                FairnessLedger.taker_id.in_(taker_ids),
                FairnessLedger.period_date >= start_date,
                FairnessLedger.period_date <= end_date,
            )
        ).all()
    )


def get_feedback_by_allocation_and_author(
    db: Session, allocation_id: int, author_id: int
) -> Feedback | None:
    return db.scalar(
        select(Feedback).where(
            Feedback.allocation_id == allocation_id,
            Feedback.author_id == author_id,
        )
    )


def create_feedback(db: Session, feedback: Feedback) -> Feedback:
    db.add(feedback)
    db.flush()
    return feedback


def list_provider_feedbacks(db: Session, provider_id: int) -> list[Feedback]:
    return list(
        db.scalars(
            select(Feedback)
            .join(Allocation, Feedback.allocation_id == Allocation.id)
            .join(FoodBatch, Allocation.batch_id == FoodBatch.id)
            .where(
                FoodBatch.provider_id == provider_id,
                Feedback.target_role == "provider",
            )
        ).all()
    )


def list_taker_feedbacks(db: Session, taker_id: int) -> list[Feedback]:
    return list(
        db.scalars(
            select(Feedback)
            .join(Allocation, Feedback.allocation_id == Allocation.id)
            .where(
                Allocation.taker_id == taker_id,
                Feedback.target_role == "taker",
            )
        ).all()
    )


def list_feedback_by_author(db: Session, author_id: int) -> list[Feedback]:
    return list(
        db.scalars(
            select(Feedback)
            .where(Feedback.author_id == author_id)
            .order_by(Feedback.created_at.desc())
        ).all()
    )


def list_reported_issues(db: Session, limit: int = 50) -> list[Feedback]:
    return list(
        db.scalars(
            select(Feedback)
            .where(Feedback.issue_reported.is_(True))
            .order_by(Feedback.created_at.desc())
            .limit(limit)
        ).all()
    )


def create_audit_log(db: Session, entry: AuditLog) -> AuditLog:
    db.add(entry)
    db.flush()
    return entry


def list_audit_logs(db: Session, limit: int = 100) -> list[AuditLog]:
    return list(
        db.scalars(
            select(AuditLog)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .limit(limit)
        ).all()
    )


def create_notification_row(db: Session, notif: Notification) -> Notification:
    db.add(notif)
    db.flush()
    return notif


def list_notifications_for_user(
    db: Session, user_id: int, limit: int = 50
) -> list[Notification]:
    return list(
        db.scalars(
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc())
            .limit(limit)
        ).all()
    )


def mark_all_notifications_read(db: Session, user_id: int) -> int:
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    return int(result.rowcount or 0)


def create_support_ticket_row(db: Session, ticket: SupportTicket) -> SupportTicket:
    db.add(ticket)
    db.flush()
    return ticket
