"""Taker Portal DTOs (no engine scores/weights/other takers; pickup_code only after confirming)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from models.enums import (
    AllocationStatus,
    BatchStatus,
    DietaryType,
    RequestStatus,
    UrgencyLevel,
)


class TakerFeedItem(BaseModel):
    batch_id: int
    title: str
    category: str
    dietary_type: DietaryType
    provider_organization: str
    pickup_address: str
    latitude: float
    longitude: float
    description: str | None = None
    handling_notes: str | None = None
    photo_url: str | None = None
    total_quantity: int
    remaining_quantity: int
    prepared_at: datetime
    pickup_end: datetime
    request_window_ends_at: datetime
    distance_km: float
    eta_minutes: float
    own_request_status: RequestStatus | None = None
    own_request_id: int | None = None
    own_requested_meals: int | None = None


class BatchRequestCreate(BaseModel):
    requested_meals: int = Field(gt=0, le=100000)
    urgency_level: UrgencyLevel = UrgencyLevel.soon
    needed_within_hours: float = Field(default=2.0, gt=0.0, le=72.0)
    notes: str | None = Field(default=None, max_length=1000)


class TakerRequestItem(BaseModel):
    id: int
    batch_id: int
    batch_title: str
    batch_status: BatchStatus
    requested_meals: int
    urgency_level: UrgencyLevel
    needed_by: datetime
    notes: str | None = None
    status: RequestStatus
    created_at: datetime


class TakerAllocationItem(BaseModel):
    id: int
    batch_id: int
    batch_title: str
    provider_organization: str
    provider_contact_phone: str
    pickup_address: str
    pickup_end: datetime
    allocated_meals: int
    status: AllocationStatus
    pickup_code: str | None = None
    confirm_expires_at: datetime | None = None
    confirmed_at: datetime | None = None
    collected_at: datetime | None = None
    collected_meals: int | None = None
    distributed_meals: int | None = None
    created_at: datetime


class TakerActivityResponse(BaseModel):
    requests: list[TakerRequestItem]
    allocations: list[TakerAllocationItem]


class DeclineRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class TakerFeedbackRequest(BaseModel):
    freshness_rating: int = Field(ge=1, le=5)
    quality_rating: int = Field(ge=1, le=5)
    packaging_rating: int = Field(ge=1, le=5)
    accuracy_rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)
    issue_reported: bool = False
