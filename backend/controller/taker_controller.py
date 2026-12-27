"""Taker Portal routes (/api/v1/taker) — delegates logic to taker_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from database import get_db
from dtos.auth_dtos import FeedbackResponse, NotificationResponse
from dtos.taker_dtos import (
    BatchRequestCreate,
    DeclineRequest,
    TakerActivityResponse,
    TakerAllocationItem,
    TakerDashboardResponse,
    TakerFeedItem,
    TakerFeedbackHistoryItem,
    TakerFeedbackRequest,
    TakerHistoryItem,
    TakerInsightsResponse,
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


@router.get("/dashboard", response_model=TakerDashboardResponse)
def get_dashboard(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> TakerDashboardResponse:
    return taker_service.taker_get_dashboard(db, current_user)


@router.get("/insights", response_model=TakerInsightsResponse)
def get_insights(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> TakerInsightsResponse:
    return taker_service.taker_get_insights(db, current_user)


@router.get("/history", response_model=list[TakerHistoryItem])
def get_history(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[TakerHistoryItem]:
    return taker_service.taker_get_history(
        db, current_user, search=search, status_filter=status_filter
    )


@router.get("/history/export")
def export_history(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    csv_data = taker_service.taker_export_history_csv(db, current_user)
    return StreamingResponse(
        iter([csv_data]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="fairfood-collections.csv"'},
    )


@router.get("/feedback", response_model=list[TakerFeedbackHistoryItem])
def list_feedback(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[TakerFeedbackHistoryItem]:
    return taker_service.taker_list_feedback(db, current_user)


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    current_user: User = Depends(require_roles(UserRole.taker)),
    db: Session = Depends(get_db),
) -> list[NotificationResponse]:
    return notifications.list_user_notifications(db, current_user)
