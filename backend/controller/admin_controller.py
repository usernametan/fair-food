"""Admin Control Center routes (/api/v1/admin) — delegates logic to admin_service."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from dtos.admin_dtos import AdminLiveResponse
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
