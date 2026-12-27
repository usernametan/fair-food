"""Provider Portal routes (/api/v1/provider) — delegates logic to provider_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from database import get_db
from dtos.auth_dtos import FeedbackResponse, NotificationResponse
from dtos.provider_dtos import (
    BatchCreateRequest,
    HandoverRequest,
    NoShowRequest,
    ProviderActionResponse,
    ProviderBatchResponse,
    ProviderFeedbackRequest,
)
from models import User, UserRole
from security import require_roles
from service import notifications, provider_service

router = APIRouter(prefix="/api/v1/provider", tags=["provider"])


@router.get("/batches", response_model=list[ProviderBatchResponse])
def list_batches(
    status_filter: str | None = Query(default=None, alias="status"),
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> list[ProviderBatchResponse]:
    return provider_service.provider_list_batches(
        db, current_user, status_filter=status_filter, category=category, search=search
    )


@router.post("/batches", response_model=ProviderBatchResponse, status_code=status.HTTP_201_CREATED)
def create_batch(
    payload: BatchCreateRequest,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderBatchResponse:
    return provider_service.provider_create_batch(db, current_user, payload)


@router.post("/allocations/{allocation_id}/handover", response_model=ProviderActionResponse)
def verify_handover(
    allocation_id: int,
    payload: HandoverRequest,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderActionResponse:
    return provider_service.provider_verify_handover(db, current_user, allocation_id, payload)


@router.post("/allocations/{allocation_id}/no-show", response_model=ProviderActionResponse)
def report_no_show(
    allocation_id: int,
    payload: NoShowRequest | None = None,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderActionResponse:
    return provider_service.provider_report_no_show(
        db, current_user, allocation_id, payload or NoShowRequest()
    )


@router.post(
    "/allocations/{allocation_id}/feedback",
    response_model=FeedbackResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_feedback(
    allocation_id: int,
    payload: ProviderFeedbackRequest,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> FeedbackResponse:
    return provider_service.provider_submit_feedback(db, current_user, allocation_id, payload)


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> list[NotificationResponse]:
    return notifications.list_user_notifications(db, current_user)
