"""Admin Control Center DTOs (full visibility into scores, weights, solver metadata, overrides)."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from models.enums import (
    AllocationStatus,
    BatchStatus,
    DietaryType,
    ProviderType,
    RequestStatus,
    TakerType,
    UrgencyLevel,
    UserRole,
)


class EngineConfigResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    request_window_minutes: int
    confirmation_ttl_minutes: int
    handover_buffer_minutes: int
    weight_urgency: float
    weight_demand: float
    weight_fairness: float
    weight_travel: float
    weight_quality: float
    weight_reliability: float
    split_penalty_k: float
    logistics_weight_mu: float
    min_pickup_base_meals: int
    fairness_window_days: int
    fairness_decay_half_life_days: float
    updated_at: datetime


class EngineConfigUpdate(BaseModel):
    request_window_minutes: int | None = Field(default=None, ge=1, le=120)
    confirmation_ttl_minutes: int | None = Field(default=None, ge=1, le=60)
    handover_buffer_minutes: int | None = Field(default=None, ge=1, le=60)
    weight_urgency: float | None = Field(default=None, ge=0.0, le=1.0)
    weight_demand: float | None = Field(default=None, ge=0.0, le=1.0)
    weight_fairness: float | None = Field(default=None, ge=0.0, le=1.0)
    weight_travel: float | None = Field(default=None, ge=0.0, le=1.0)
    weight_quality: float | None = Field(default=None, ge=0.0, le=1.0)
    weight_reliability: float | None = Field(default=None, ge=0.0, le=1.0)
    split_penalty_k: float | None = Field(default=None, ge=0.0, le=1000.0)
    logistics_weight_mu: float | None = Field(default=None, ge=0.0, le=100.0)
    min_pickup_base_meals: int | None = Field(default=None, ge=1, le=500)
    fairness_window_days: int | None = Field(default=None, ge=1, le=90)
    fairness_decay_half_life_days: float | None = Field(default=None, gt=0.0, le=90.0)
    reason: str | None = Field(default=None, max_length=500)


class AdminReasonRequest(BaseModel):
    reason: str = Field(default="Admin action", max_length=500)


class AdminManualAssignRequest(BaseModel):
    taker_id: int
    allocated_meals: int = Field(gt=0)
    reason: str = Field(default="Manual admin assignment", max_length=500)


class AdminAllocationOverrideRequest(BaseModel):
    taker_id: int | None = None
    allocated_meals: int | None = Field(default=None, gt=0)
    reason: str = Field(default="Manual admin override", max_length=500)


class AdminAllocationDetail(BaseModel):
    id: int
    batch_id: int
    request_id: int | None
    taker_id: int
    taker_organization: str
    allocated_meals: int
    pickup_code: str
    status: AllocationStatus
    is_manual_override: bool
    priority_score: float | None
    score_breakdown_json: dict[str, Any] | None
    distance_km: float | None
    eta_minutes: float | None
    confirm_expires_at: datetime | None
    confirmed_at: datetime | None
    collected_at: datetime | None
    collected_meals: int | None
    distributed_meals: int | None
    failure_reason: str | None
    avoidable_taker_failure: bool
    created_at: datetime


class AdminRequestDetail(BaseModel):
    id: int
    batch_id: int
    taker_id: int
    taker_organization: str
    requested_meals: int
    urgency_level: UrgencyLevel
    needed_by: datetime
    notes: str | None
    status: RequestStatus
    created_at: datetime


class AdminBatchDetail(BaseModel):
    id: int
    provider_id: int
    provider_organization: str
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
    safety_confirmed: bool
    auto_allocate_paused: bool
    status: BatchStatus
    created_at: datetime
    requests: list[AdminRequestDetail]
    allocations: list[AdminAllocationDetail]


class AdminProviderSummary(BaseModel):
    id: int
    user_id: int
    email: str
    organization_name: str
    provider_type: ProviderType
    latitude: float
    longitude: float
    is_active: bool
    quality_score: float
    rating_count: int
    completed_donations: int
    total_meals_donated: int


class AdminTakerSummary(BaseModel):
    id: int
    user_id: int
    email: str
    organization_name: str
    taker_type: TakerType
    latitude: float
    longitude: float
    is_active: bool
    is_verified: bool
    service_radius_km: float
    max_capacity_meals: int
    reliability_score: float
    completed_pickups: int
    avoidable_failures: int


class AdminIssueItem(BaseModel):
    feedback_id: int
    allocation_id: int
    author_id: int
    target_role: str
    comment: str | None
    created_at: datetime


class AdminKpis(BaseModel):
    total_batches: int
    open_batches: int
    pending_requests: int
    awaiting_confirmation: int
    active_allocations: int
    completed_allocations: int
    total_meals_listed: int
    total_meals_allocated: int
    total_meals_collected: int
    utilization_pct: float
    fairness_disparity_g: float
    reported_issues_count: int


class AdminLiveResponse(BaseModel):
    kpis: AdminKpis
    engine_config: EngineConfigResponse
    batches: list[AdminBatchDetail]
    providers: list[AdminProviderSummary]
    takers: list[AdminTakerSummary]
    reported_issues: list[AdminIssueItem]


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_id: int | None
    actor_email: str
    action: str
    target_type: str
    target_id: int | None
    reason: str | None
    details_json: dict[str, Any] | None
    created_at: datetime


class AdminUserItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: datetime
