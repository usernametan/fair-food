"""Admin Control Center routes (/api/v1/admin) — delegates logic to admin_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from database import get_db
from dtos.admin_dtos import (
    AdminAllocationDetail,
    AdminAllocationOverrideRequest,
    AdminBatchDetail,
    AdminLiveResponse,
    AdminManualAssignRequest,
    AdminReasonRequest,
    AdminUserItem,
    AuditLogResponse,
    EngineConfigResponse,
    EngineConfigUpdate,
)
from models import User, UserRole
from security import require_roles
from service import admin_service

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])


@router.get("/live", response_model=AdminLiveResponse)
def get_live(
    _admin: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> AdminLiveResponse:
    return admin_service.admin_get_live(db)


@router.get("/engine-config", response_model=EngineConfigResponse)
def read_engine_config(
    _admin: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> EngineConfigResponse:
    return admin_service.admin_read_engine_config(db)


@router.put("/engine-config", response_model=EngineConfigResponse)
def update_engine_config(
    payload: EngineConfigUpdate,
    admin_user: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> EngineConfigResponse:
    return admin_service.admin_update_engine_config(db, admin_user, payload)


@router.post("/batches/{batch_id}/toggle-pause", response_model=AdminBatchDetail)
def toggle_batch_pause(
    batch_id: int,
    payload: AdminReasonRequest | None = None,
    admin_user: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> AdminBatchDetail:
    return admin_service.admin_toggle_batch_pause(db, admin_user, batch_id, payload)


@router.post("/batches/{batch_id}/force-allocate", response_model=AdminBatchDetail)
def force_allocate(
    batch_id: int,
    payload: AdminReasonRequest | None = None,
    admin_user: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> AdminBatchDetail:
    return admin_service.admin_force_allocate(db, admin_user, batch_id, payload)


@router.post(
    "/batches/{batch_id}/manual-assign",
    response_model=AdminAllocationDetail,
    status_code=status.HTTP_201_CREATED,
)
def manual_assign(
    batch_id: int,
    payload: AdminManualAssignRequest,
    admin_user: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> AdminAllocationDetail:
    return admin_service.admin_manual_assign(db, admin_user, batch_id, payload)


@router.patch("/allocations/{allocation_id}/override", response_model=AdminAllocationDetail)
def override_allocation(
    allocation_id: int,
    payload: AdminAllocationOverrideRequest,
    admin_user: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> AdminAllocationDetail:
    return admin_service.admin_override_allocation(db, admin_user, allocation_id, payload)


@router.post("/allocations/{allocation_id}/cancel", response_model=AdminAllocationDetail)
def cancel_allocation(
    allocation_id: int,
    payload: AdminReasonRequest | None = None,
    admin_user: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> AdminAllocationDetail:
    return admin_service.admin_cancel_allocation(db, admin_user, allocation_id, payload)


@router.get("/audit-logs", response_model=list[AuditLogResponse])
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _admin: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> list[AuditLogResponse]:
    return admin_service.admin_list_audit_logs(db, limit)


@router.get("/users", response_model=list[AdminUserItem])
def list_users(
    _admin: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> list[AdminUserItem]:
    return admin_service.admin_list_users(db)


@router.patch("/users/{user_id}/toggle-active", response_model=AdminUserItem)
def toggle_user_active(
    user_id: int,
    payload: AdminReasonRequest | None = None,
    admin_user: User = Depends(require_roles(UserRole.admin)),
    db: Session = Depends(get_db),
) -> AdminUserItem:
    return admin_service.admin_toggle_user_active(db, admin_user, user_id, payload)
