"""Auth & shared response DTOs (zero engine scores leaked to Provider or Taker)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from models.enums import ProviderType, TakerType, UserRole


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)
    role: UserRole

    organization_name: str = Field(min_length=1, max_length=255)
    provider_type: ProviderType = ProviderType.restaurant
    taker_type: TakerType = TakerType.ngo
    contact_phone: str = Field(default="", max_length=50)
    address: str = Field(default="", max_length=500)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)

    service_radius_km: float = Field(default=20.0, gt=0.0, le=200.0)
    typical_beneficiaries: int = Field(default=50, ge=1, le=100000)
    max_capacity_meals: int = Field(default=100, ge=1, le=100000)
    accepted_categories: list[str] = Field(default_factory=list)
    accepts_veg: bool = True
    accepts_non_veg: bool = True

    @field_validator("full_name", "organization_name")
    @classmethod
    def _must_not_be_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field must not be blank")
        return stripped

    @model_validator(mode="after")
    def _validate_taker_dietary_preferences(self) -> RegisterRequest:
        if self.role == UserRole.taker and not (self.accepts_veg or self.accepts_non_veg):
            raise ValueError("Taker must accept at least one dietary type (veg or non_veg)")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    expected_role: UserRole | None = None


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class ProviderProfileSelf(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    organization_name: str
    provider_type: ProviderType
    contact_phone: str
    address: str
    latitude: float
    longitude: float
    completed_donations: int
    total_meals_donated: int


class TakerProfileSelf(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    organization_name: str
    taker_type: TakerType
    contact_phone: str
    address: str
    latitude: float
    longitude: float
    service_radius_km: float
    typical_beneficiaries: int
    max_capacity_meals: int
    accepted_categories: list[str]
    accepts_veg: bool
    accepts_non_veg: bool
    completed_pickups: int
    is_verified: bool


class UserMeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: datetime
    provider_profile: ProviderProfileSelf | None = None
    taker_profile: TakerProfileSelf | None = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserMeResponse


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    body: str
    type: str
    is_read: bool
    created_at: datetime


class FeedbackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    allocation_id: int
    target_role: str
    issue_reported: bool
    created_at: datetime


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class SupportTicketCreate(BaseModel):
    subject: str = Field(min_length=1, max_length=255)
    category: str = Field(default="general", max_length=64)
    message: str = Field(min_length=1, max_length=2000)


class SupportTicketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject: str
    category: str
    status: str
    created_at: datetime


class MessageResponse(BaseModel):
    message: str
    updated_count: int = 0
