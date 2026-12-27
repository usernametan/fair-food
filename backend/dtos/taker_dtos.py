"""Taker Portal DTOs (no engine scores/weights/other takers; pickup_code only after confirming)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from models.enums import DietaryType, RequestStatus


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
