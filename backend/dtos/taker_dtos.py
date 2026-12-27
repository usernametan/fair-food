"""Taker Portal DTOs (no engine scores/weights/other takers; pickup_code only after confirming)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

from models.enums import (
    AllocationStatus,
    BatchStatus,
    DietaryType,
    RequestStatus,
    TakerType,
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


class TakerMonthlyPoint(BaseModel):
    month: str
    meals: int


class TakerCategoryPoint(BaseModel):
    category: str
    meals: int


class TakerProviderPoint(BaseModel):
    provider: str
    meals: int


class TakerDashboardKpis(BaseModel):
    total_meals_collected: int
    active_requests: int
    upcoming_pickups: int
    successful_collections: int
    unread_notifications: int


class TakerDashboardMyReq(BaseModel):
    status: RequestStatus


class TakerDashboardNearbyBatch(BaseModel):
    id: int
    title: str
    provider_name: str
    category: str
    dietary_type: DietaryType
    remaining_quantity: int
    distance_km: float
    eta_minutes: float
    photo_url: str | None = None
    request_window_ends_at: datetime
    my_request: TakerDashboardMyReq | None = None


class TakerDashboardUpcomingPickup(BaseModel):
    id: int
    batch_title: str
    provider_name: str
    allocated_meals: int
    status: AllocationStatus
    pickup_end: datetime
    confirm_expires_at: datetime | None = None


class TakerDashboardActiveRequest(BaseModel):
    id: int
    batch_id: int
    batch_title: str
    batch_photo_url: str | None = None
    provider_name: str
    requested_meals: int
    status: RequestStatus
    request_window_ends_at: datetime


class TakerDashboardActivityItem(BaseModel):
    id: int
    title: str
    body: str
    created_at: datetime


class TakerDashboardResponse(BaseModel):
    organization_name: str
    kpis: TakerDashboardKpis
    nearby_batches: list[TakerDashboardNearbyBatch]
    upcoming_pickups: list[TakerDashboardUpcomingPickup]
    active_requests: list[TakerDashboardActiveRequest]
    recent_activity: list[TakerDashboardActivityItem]


class TakerInsightsResponse(BaseModel):
    total_meals_collected: int
    successful_collections: int
    avg_meals_per_pickup: float
    providers_collected_from: int
    monthly_trend: list[TakerMonthlyPoint]
    category_distribution: list[TakerCategoryPoint]
    provider_summary: list[TakerProviderPoint]


class TakerHistoryItem(BaseModel):
    id: int
    batch_title: str
    batch_photo_url: str | None = None
    provider_name: str
    allocated_meals: int
    collected_meals: int | None = None
    status: AllocationStatus
    collected_at: datetime | None = None
    created_at: datetime


class TakerFeedbackHistoryItem(BaseModel):
    id: int
    batch_title: str
    provider_name: str
    freshness_rating: int
    quality_rating: int
    packaging_rating: int
    accuracy_rating: int
    comment: str
    issue_reported: bool


class TakerBatchMyReqSummary(BaseModel):
    requested_meals: int
    urgency_level: UrgencyLevel
    status: RequestStatus


class TakerBatchDetailResponse(BaseModel):
    id: int
    title: str
    provider_name: str
    provider_verified: bool = True
    provider_phone: str
    category: str
    dietary_type: DietaryType
    remaining_quantity: int
    remaining_capacity: int
    max_requestable: int
    pickup_address: str
    pickup_instructions: str = ""
    description: str = ""
    handling_notes: str = ""
    photo_url: str | None = None
    pickup_end: datetime
    request_window_ends_at: datetime
    distance_km: float
    eta_minutes: float
    status: BatchStatus
    my_request: TakerBatchMyReqSummary | None = None


class TakerRequestListItem(BaseModel):
    id: int
    batch_id: int
    batch_title: str
    batch_photo_url: str | None = None
    provider_name: str
    requested_meals: int
    allocated_meals: int | None = None
    urgency_level: UrgencyLevel
    notes: str = ""
    status: str
    allocation_id: int | None = None
    confirm_expires_at: datetime | None = None
    created_at: datetime


class TakerPickupListItem(BaseModel):
    id: int
    batch_id: int
    batch_title: str
    batch_category: str
    batch_photo_url: str | None = None
    provider_name: str
    provider_phone: str
    pickup_address: str
    pickup_instructions: str = ""
    pickup_lat: float
    pickup_lng: float
    allocated_meals: int
    collected_meals: int | None = None
    pickup_code: str | None = None
    status: AllocationStatus
    confirm_expires_at: datetime | None = None
    distance_km: float
    eta_minutes: float
    assigned_coordinator: str | None = None
    is_rated: bool = False


class TakerProfileDetail(BaseModel):
    organization_name: str
    taker_type: TakerType
    contact_person: str
    contact_phone: str
    registration_number: str = ""
    description: str = ""
    address: str
    latitude: float
    longitude: float
    service_radius_km: float
    typical_beneficiaries: int
    daily_meal_requirement: int
    max_capacity_meals: int
    accepts_veg: bool
    accepts_non_veg: bool
    verification_status: str


class TakerProfileUpdateRequest(BaseModel):
    organization_name: str | None = Field(default=None, min_length=1, max_length=255)
    taker_type: TakerType | None = None
    contact_phone: str | None = Field(default=None, max_length=50)
    address: str | None = Field(default=None, max_length=500)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    service_radius_km: float | None = Field(default=None, gt=0.0, le=200.0)
    typical_beneficiaries: int | None = Field(default=None, ge=1, le=100000)
    max_capacity_meals: int | None = Field(default=None, ge=1, le=100000)
    accepts_veg: bool | None = None
    accepts_non_veg: bool | None = None

    @model_validator(mode="after")
    def _validate_dietary(self) -> TakerProfileUpdateRequest:
        if self.accepts_veg is False and self.accepts_non_veg is False:
            raise ValueError("Taker must accept at least one dietary type (veg or non_veg)")
        return self


class TeamMemberCreateRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    phone: str = Field(default="", max_length=50)
    role: str = Field(default="pickup_coordinator", max_length=64)


class TeamMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    phone: str
    role: str


class CoordinatorAssignRequest(BaseModel):
    coordinator_name: str = Field(default="", max_length=255)
