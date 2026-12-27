"""Provider Portal DTOs (no engine scores, weights, breakdowns, or applicant names while open)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from models.enums import AllocationStatus, BatchStatus, DietaryType


class BatchCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    category: str = Field(default="cooked_meals", min_length=1, max_length=100)
    dietary_type: DietaryType
    total_quantity: int = Field(gt=0, le=100000)
    prepared_at: datetime
    pickup_end: datetime
    pickup_address: str = Field(min_length=1, max_length=500)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    description: str | None = None
    handling_notes: str | None = None
    photo_url: str | None = Field(default=None, max_length=500)
    safety_confirmed: bool

    @field_validator("title", "category", "pickup_address")
    @classmethod
    def _must_not_be_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field must not be blank")
        return stripped


class ProviderAssignedAllocation(BaseModel):
    id: int
    taker_organization: str
    taker_contact_phone: str
    allocated_meals: int
    status: AllocationStatus
    confirm_expires_at: datetime | None = None
    confirmed_at: datetime | None = None
    collected_at: datetime | None = None
    collected_meals: int | None = None
    distributed_meals: int | None = None


class ProviderBatchResponse(BaseModel):
    id: int
    title: str
    category: str
    dietary_type: DietaryType
    total_quantity: int
    remaining_quantity: int
    prepared_at: datetime
    pickup_end: datetime
    request_window_ends_at: datetime
    pickup_address: str
    latitude: float
    longitude: float
    description: str | None = None
    handling_notes: str | None = None
    photo_url: str | None = None
    safety_confirmed: bool
    status: BatchStatus
    created_at: datetime
    request_count: int
    allocated_total: int = 0
    winner_count: int = 0
    assigned_allocations: list[ProviderAssignedAllocation] = Field(default_factory=list)


class HandoverRequest(BaseModel):
    pickup_code: str = Field(min_length=4, max_length=8)
    collected_meals: int = Field(gt=0)
    distributed_meals: int | None = Field(default=None, ge=0)


class NoShowRequest(BaseModel):
    reason: str = Field(default="Taker did not arrive for pickup", max_length=500)
    avoidable_taker_failure: bool = True


class ProviderFeedbackRequest(BaseModel):
    punctuality_rating: int = Field(ge=1, le=5)
    communication_rating: int = Field(ge=1, le=5)
    quantity_matched: bool = True
    comment: str | None = Field(default=None, max_length=1000)
    issue_reported: bool = False


class ProviderActionResponse(BaseModel):
    status: str
    allocation_id: int
    allocation_status: AllocationStatus
    batch_id: int
    batch_status: BatchStatus
    remaining_quantity: int
    message: str
