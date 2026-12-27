"""Provider Portal DTOs (no engine scores, weights, breakdowns, or applicant names while open)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from models.enums import AllocationStatus, BatchStatus, DietaryType, ProviderType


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
    save_as_draft: bool = False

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


class ProviderDashboardKpis(BaseModel):
    total_meals_donated: int
    total_batches: int
    successful_pickups: int
    active_batches: int
    organizations_reached: int
    pickup_completion_rate: float


class ProviderDashboardBatchAlloc(BaseModel):
    eta_minutes: float
    taker_name: str


class ProviderDashboardActiveBatch(BaseModel):
    id: int
    title: str
    category: str
    dietary_type: DietaryType
    total_quantity: int
    request_count: int
    status: BatchStatus
    photo_url: str | None = None
    request_window_ends_at: datetime
    allocations: list[ProviderDashboardBatchAlloc] = Field(default_factory=list)


class ProviderDashboardActivityItem(BaseModel):
    id: int
    event_type: str
    title: str
    description: str
    created_at: datetime


class MonthlyMealPoint(BaseModel):
    month: str
    meals: int


class CategoryMealPoint(BaseModel):
    category: str
    meals: int


class MilestoneItem(BaseModel):
    target: int
    label: str
    achieved: bool


class ProviderDashboardResponse(BaseModel):
    organization_name: str
    kpis: ProviderDashboardKpis
    active_batches: list[ProviderDashboardActiveBatch]
    recent_activity: list[ProviderDashboardActivityItem]
    monthly_trend: list[MonthlyMealPoint]


class ProviderAnalyticsResponse(BaseModel):
    total_meals_donated: int
    waste_diverted_kg: float
    completed_donations: int
    organizations_reached: int
    pickup_completion_rate: float
    monthly_trend: list[MonthlyMealPoint]
    category_distribution: list[CategoryMealPoint]
    milestones: list[MilestoneItem]


class ProviderHistoryItem(BaseModel):
    id: int
    title: str
    category: str
    dietary_type: DietaryType
    total_quantity: int
    allocated_total: int
    winner_count: int
    status: BatchStatus
    created_at: datetime


class ProviderFeedbackItem(BaseModel):
    id: int
    batch_title: str
    taker_name: str
    punctuality_rating: int
    communication_rating: int
    comment: str
    created_at: datetime


class BatchEventItem(BaseModel):
    id: int
    title: str
    description: str
    created_at: datetime


class ProviderBatchDetailResponse(ProviderBatchResponse):
    events: list[BatchEventItem] = Field(default_factory=list)


class ProviderBatchUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    handling_notes: str | None = None
    photo_url: str | None = Field(default=None, max_length=500)
    safety_confirmed: bool | None = None
    publish: bool = False


class ProviderBatchCancelRequest(BaseModel):
    reason: str = Field(default="Cancelled by provider", max_length=500)


class ProviderAllocationListItem(BaseModel):
    id: int
    batch_id: int
    batch_title: str
    taker_name: str
    taker_type: str
    taker_address: str
    taker_phone: str
    allocated_meals: int
    collected_meals: int | None = None
    status: AllocationStatus
    eta_minutes: float
    distance_km: float
    confirm_expires_at: datetime | None = None
    collected_at: datetime | None = None
    is_rated: bool = False


class ProviderReceiptResponse(BaseModel):
    receipt_no: str
    batch_id: int
    batch_title: str
    provider_name: str
    taker_name: str
    allocated_meals: int
    collected_meals: int
    distributed_meals: int
    otp_verified: bool
    collected_at: datetime | None = None


class ProviderProfileDetail(BaseModel):
    organization_name: str
    provider_type: ProviderType
    contact_phone: str
    contact_person: str
    address: str
    latitude: float
    longitude: float
    operating_hours: str = "08:00 - 22:00"
    pickup_instructions: str = ""
    verification_status: str = "verified"


class ProviderProfileUpdateRequest(BaseModel):
    organization_name: str | None = Field(default=None, min_length=1, max_length=255)
    provider_type: ProviderType | None = None
    contact_phone: str | None = Field(default=None, max_length=50)
    address: str | None = Field(default=None, max_length=500)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)


class ImageUploadResponse(BaseModel):
    url: str
