"""Provider Portal routes (/api/v1/provider) — delegates logic to provider_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from database import get_db
from dtos.auth_dtos import (
    ChangePasswordRequest,
    FeedbackResponse,
    MessageResponse,
    NotificationResponse,
    SupportTicketCreate,
    SupportTicketResponse,
)
from dtos.provider_dtos import (
    BatchCreateRequest,
    HandoverRequest,
    ImageUploadResponse,
    NoShowRequest,
    ProviderActionResponse,
    ProviderAllocationListItem,
    ProviderAnalyticsResponse,
    ProviderBatchCancelRequest,
    ProviderBatchDetailResponse,
    ProviderBatchResponse,
    ProviderBatchUpdateRequest,
    ProviderDashboardResponse,
    ProviderFeedbackItem,
    ProviderFeedbackRequest,
    ProviderHistoryItem,
    ProviderProfileDetail,
    ProviderProfileUpdateRequest,
    ProviderReceiptResponse,
)
from models import User, UserRole
from security import change_user_password, require_roles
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


@router.get("/batches/{batch_id}", response_model=ProviderBatchDetailResponse)
def get_batch_detail(
    batch_id: int,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderBatchDetailResponse:
    return provider_service.provider_get_batch_detail(db, current_user, batch_id)


@router.put("/batches/{batch_id}", response_model=ProviderBatchResponse)
def update_batch(
    batch_id: int,
    payload: ProviderBatchUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderBatchResponse:
    return provider_service.provider_update_batch(db, current_user, batch_id, payload)


@router.post("/batches/{batch_id}/cancel", response_model=ProviderBatchResponse)
def cancel_batch(
    batch_id: int,
    payload: ProviderBatchCancelRequest | None = None,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderBatchResponse:
    return provider_service.provider_cancel_batch(db, current_user, batch_id, payload)


@router.get("/allocations", response_model=list[ProviderAllocationListItem])
def list_allocations(
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> list[ProviderAllocationListItem]:
    return provider_service.provider_list_allocations(
        db, current_user, status_filter=status_filter
    )


@router.get("/allocations/{allocation_id}/receipt", response_model=ProviderReceiptResponse)
def get_allocation_receipt(
    allocation_id: int,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderReceiptResponse:
    return provider_service.provider_get_receipt(db, current_user, allocation_id)


@router.get("/profile", response_model=ProviderProfileDetail)
def get_profile(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderProfileDetail:
    return provider_service.provider_get_profile(db, current_user)


@router.put("/profile", response_model=ProviderProfileDetail)
def update_profile(
    payload: ProviderProfileUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderProfileDetail:
    return provider_service.provider_update_profile(db, current_user, payload)


@router.post("/uploads/image", response_model=ImageUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    _current_user: User = Depends(require_roles(UserRole.provider)),
) -> ImageUploadResponse:
    return await provider_service.provider_upload_image(file)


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


@router.get("/dashboard", response_model=ProviderDashboardResponse)
def get_dashboard(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderDashboardResponse:
    return provider_service.provider_get_dashboard(db, current_user)


@router.get("/analytics", response_model=ProviderAnalyticsResponse)
def get_analytics(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> ProviderAnalyticsResponse:
    return provider_service.provider_get_analytics(db, current_user)


@router.get("/history", response_model=list[ProviderHistoryItem])
def get_history(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> list[ProviderHistoryItem]:
    return provider_service.provider_get_history(
        db, current_user, search=search, status_filter=status_filter
    )


@router.get("/history/export")
def export_history(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    csv_data = provider_service.provider_export_history_csv(db, current_user)
    return StreamingResponse(
        iter([csv_data]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="fairfood-donations.csv"'},
    )


@router.get("/feedback", response_model=list[ProviderFeedbackItem])
def list_feedback(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> list[ProviderFeedbackItem]:
    return provider_service.provider_list_feedback(db, current_user)


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> list[NotificationResponse]:
    return notifications.list_user_notifications(db, current_user)


@router.post("/notifications/read-all", response_model=MessageResponse)
def mark_notifications_read_all(
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    return notifications.mark_all_read(db, current_user)


@router.post("/account/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    return change_user_password(db, current_user, payload)


@router.post(
    "/support/tickets",
    response_model=SupportTicketResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_support_ticket(
    payload: SupportTicketCreate,
    current_user: User = Depends(require_roles(UserRole.provider)),
    db: Session = Depends(get_db),
) -> SupportTicketResponse:
    return notifications.create_support_ticket(db, current_user, payload)
