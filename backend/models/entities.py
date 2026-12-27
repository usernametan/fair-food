"""SQLAlchemy 2.0 ORM models for all 11 FAIR-FOOD tables."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base, UTCDateTime, utcnow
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


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, native_enum=False, length=32), nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)

    provider_profile: Mapped[ProviderProfile | None] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    taker_profile: Mapped[TakerProfile | None] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    notifications: Mapped[list[Notification]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class ProviderProfile(Base):
    __tablename__ = "provider_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    organization_name: Mapped[str] = mapped_column(String(255), nullable=False)
    provider_type: Mapped[ProviderType] = mapped_column(
        SAEnum(ProviderType, native_enum=False, length=32),
        default=ProviderType.restaurant,
        nullable=False,
    )
    contact_phone: Mapped[str] = mapped_column(String(50), default="", nullable=False)
    address: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    quality_score: Mapped[float] = mapped_column(Float, default=75.0, nullable=False)
    rating_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed_donations: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_meals_donated: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    user: Mapped[User] = relationship(back_populates="provider_profile")
    batches: Mapped[list[FoodBatch]] = relationship(back_populates="provider")


class TakerProfile(Base):
    __tablename__ = "taker_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    organization_name: Mapped[str] = mapped_column(String(255), nullable=False)
    taker_type: Mapped[TakerType] = mapped_column(
        SAEnum(TakerType, native_enum=False, length=32),
        default=TakerType.ngo,
        nullable=False,
    )
    contact_phone: Mapped[str] = mapped_column(String(50), default="", nullable=False)
    address: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    service_radius_km: Mapped[float] = mapped_column(Float, default=20.0, nullable=False)
    typical_beneficiaries: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    max_capacity_meals: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    accepted_categories: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    accepts_veg: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    accepts_non_veg: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reliability_score: Mapped[float] = mapped_column(Float, default=75.0, nullable=False)
    completed_pickups: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avoidable_failures: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    user: Mapped[User] = relationship(back_populates="taker_profile")
    requests: Mapped[list[BatchRequest]] = relationship(back_populates="taker")
    allocations: Mapped[list[Allocation]] = relationship(back_populates="taker")
    fairness_entries: Mapped[list[FairnessLedger]] = relationship(back_populates="taker")


class FoodBatch(Base):
    __tablename__ = "food_batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    provider_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("provider_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(100), default="cooked_meals", nullable=False)
    dietary_type: Mapped[DietaryType] = mapped_column(
        SAEnum(DietaryType, native_enum=False, length=32), nullable=False
    )
    total_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    remaining_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    prepared_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    pickup_end: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    request_window_ends_at: Mapped[datetime] = mapped_column(
        UTCDateTime, index=True, nullable=False
    )
    pickup_address: Mapped[str] = mapped_column(String(500), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    handling_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    safety_confirmed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    auto_allocate_paused: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[BatchStatus] = mapped_column(
        SAEnum(BatchStatus, native_enum=False, length=32),
        default=BatchStatus.open,
        index=True,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)

    provider: Mapped[ProviderProfile] = relationship(back_populates="batches")
    requests: Mapped[list[BatchRequest]] = relationship(
        back_populates="batch", cascade="all, delete-orphan"
    )
    allocations: Mapped[list[Allocation]] = relationship(
        back_populates="batch", cascade="all, delete-orphan"
    )


class BatchRequest(Base):
    __tablename__ = "batch_requests"
    __table_args__ = (UniqueConstraint("batch_id", "taker_id", name="uq_batch_request_taker"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("food_batches.id", ondelete="CASCADE"), index=True, nullable=False
    )
    taker_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("taker_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    requested_meals: Mapped[int] = mapped_column(Integer, nullable=False)
    urgency_level: Mapped[UrgencyLevel] = mapped_column(
        SAEnum(UrgencyLevel, native_enum=False, length=32),
        default=UrgencyLevel.soon,
        nullable=False,
    )
    needed_by: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[RequestStatus] = mapped_column(
        SAEnum(RequestStatus, native_enum=False, length=32),
        default=RequestStatus.pending,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)

    batch: Mapped[FoodBatch] = relationship(back_populates="requests")
    taker: Mapped[TakerProfile] = relationship(back_populates="requests")
    allocations: Mapped[list[Allocation]] = relationship(back_populates="request")


class Allocation(Base):
    __tablename__ = "allocations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("food_batches.id", ondelete="CASCADE"), index=True, nullable=False
    )
    request_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("batch_requests.id", ondelete="SET NULL"), nullable=True
    )
    taker_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("taker_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    allocated_meals: Mapped[int] = mapped_column(Integer, nullable=False)
    pickup_code: Mapped[str] = mapped_column(String(8), nullable=False)
    otp_failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[AllocationStatus] = mapped_column(
        SAEnum(AllocationStatus, native_enum=False, length=32),
        default=AllocationStatus.awaiting_confirmation,
        index=True,
        nullable=False,
    )
    is_manual_override: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Admin-only fields (never serialized to Provider or Taker DTOs)
    priority_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_breakdown_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    distance_km: Mapped[float | None] = mapped_column(Float, nullable=True)
    eta_minutes: Mapped[float | None] = mapped_column(Float, nullable=True)

    confirm_expires_at: Mapped[datetime | None] = mapped_column(
        UTCDateTime, index=True, nullable=True
    )
    confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    collected_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    collected_meals: Mapped[int | None] = mapped_column(Integer, nullable=True)
    distributed_meals: Mapped[int | None] = mapped_column(Integer, nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    avoidable_taker_failure: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    assigned_coordinator: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)

    batch: Mapped[FoodBatch] = relationship(back_populates="allocations")
    request: Mapped[BatchRequest | None] = relationship(back_populates="allocations")
    taker: Mapped[TakerProfile] = relationship(back_populates="allocations")
    feedback_entries: Mapped[list[Feedback]] = relationship(
        back_populates="allocation", cascade="all, delete-orphan"
    )


class EngineConfig(Base):
    __tablename__ = "engine_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    request_window_minutes: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    confirmation_ttl_minutes: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    handover_buffer_minutes: Mapped[int] = mapped_column(Integer, default=10, nullable=False)

    weight_urgency: Mapped[float] = mapped_column(Float, default=0.25, nullable=False)
    weight_demand: Mapped[float] = mapped_column(Float, default=0.20, nullable=False)
    weight_fairness: Mapped[float] = mapped_column(Float, default=0.20, nullable=False)
    weight_travel: Mapped[float] = mapped_column(Float, default=0.15, nullable=False)
    weight_quality: Mapped[float] = mapped_column(Float, default=0.10, nullable=False)
    weight_reliability: Mapped[float] = mapped_column(Float, default=0.10, nullable=False)

    split_penalty_k: Mapped[float] = mapped_column(Float, default=12.0, nullable=False)
    logistics_weight_mu: Mapped[float] = mapped_column(Float, default=0.5, nullable=False)
    min_pickup_base_meals: Mapped[int] = mapped_column(Integer, default=10, nullable=False)

    fairness_window_days: Mapped[int] = mapped_column(Integer, default=14, nullable=False)
    fairness_decay_half_life_days: Mapped[float] = mapped_column(
        Float, default=7.0, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_email: Mapped[str] = mapped_column(String(255), default="system", nullable=False)
    action: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    target_type: Mapped[str] = mapped_column(String(80), nullable=False)
    target_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    details_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)


class Feedback(Base):
    __tablename__ = "feedback"
    __table_args__ = (UniqueConstraint("allocation_id", "author_id", name="uq_feedback_author"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    allocation_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("allocations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    author_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    target_role: Mapped[str] = mapped_column(String(32), nullable=False)

    freshness_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    quality_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    packaging_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    accuracy_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)

    punctuality_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    communication_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    quantity_matched: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    issue_reported: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)

    allocation: Mapped[Allocation] = relationship(back_populates="feedback_entries")


class FairnessLedger(Base):
    __tablename__ = "fairness_ledger"
    __table_args__ = (
        UniqueConstraint("taker_id", "period_date", name="uq_fairness_taker_period"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    taker_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("taker_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    period_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    meals_requested: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    meals_offered: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    meals_confirmed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    meals_received: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    meals_distributed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    taker: Mapped[TakerProfile] = relationship(back_populates="fairness_entries")


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[str] = mapped_column(String(64), default="info", nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)

    user: Mapped[User] = relationship(back_populates="notifications")


class TeamMember(Base):
    __tablename__ = "team_members"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    taker_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("taker_profiles.id", ondelete="CASCADE"), index=True, nullable=False
    )
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str] = mapped_column(String(50), default="", nullable=False)
    role: Mapped[str] = mapped_column(String(64), default="pickup_coordinator", nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="general", nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="open", nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, nullable=False)
