"""Domain enums for FAIR-FOOD models and DTOs."""

from enum import Enum


class UserRole(str, Enum):
    provider = "provider"
    taker = "taker"
    admin = "admin"


class ProviderType(str, Enum):
    restaurant = "restaurant"
    hotel = "hotel"
    canteen = "canteen"
    caterer = "caterer"


class TakerType(str, Enum):
    ngo = "ngo"
    community_kitchen = "community_kitchen"
    shelter = "shelter"


class DietaryType(str, Enum):
    veg = "veg"
    non_veg = "non_veg"
    mixed = "mixed"


class UrgencyLevel(str, Enum):
    immediate = "immediate"
    soon = "soon"
    flexible = "flexible"


class BatchStatus(str, Enum):
    draft = "draft"
    open = "open"
    partially_allocated = "partially_allocated"
    allocated = "allocated"
    completed = "completed"
    unallocated = "unallocated"
    expired = "expired"
    cancelled = "cancelled"


class RequestStatus(str, Enum):
    pending = "pending"
    allocated = "allocated"
    partially_allocated = "partially_allocated"
    not_selected = "not_selected"
    withdrawn = "withdrawn"


class AllocationStatus(str, Enum):
    awaiting_confirmation = "awaiting_confirmation"
    confirmed = "confirmed"
    declined = "declined"
    expired = "expired"
    collected = "collected"
    no_show = "no_show"
    cancelled = "cancelled"
