"""Idempotent demo database seeder (admin, providers, takers, engine config, sample batches)."""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from database import utcnow
from models import (
    BatchStatus,
    DietaryType,
    FoodBatch,
    ProviderProfile,
    ProviderType,
    TakerProfile,
    TakerType,
    User,
    UserRole,
)
from repo import batch_repo, engine_repo, user_repo
from security import hash_password
from service.allocator import log_audit

DEMO_ACCOUNTS = {
    "admin": ("admin@fairfood.org", "AdminPass123!", "FAIR-FOOD Administrator"),
    "providers": [
        {
            "email": "hotel@fairfood.org",
            "password": "Provider123!",
            "full_name": "Arjun Mehta",
            "organization_name": "Grand Horizon Hotel",
            "provider_type": ProviderType.hotel,
            "contact_phone": "+91-98450-10001",
            "address": "12 MG Road, Bengaluru",
            "latitude": 12.9756,
            "longitude": 77.6066,
        },
        {
            "email": "canteen@fairfood.org",
            "password": "Provider123!",
            "full_name": "Meera Nair",
            "organization_name": "TechPark Central Canteen",
            "provider_type": ProviderType.canteen,
            "contact_phone": "+91-98450-10002",
            "address": "80 Feet Road, Koramangala, Bengaluru",
            "latitude": 12.9352,
            "longitude": 77.6245,
        },
    ],
    "takers": [
        {
            "email": "hope@fairfood.org",
            "password": "Taker123!",
            "full_name": "Priya Sharma",
            "organization_name": "Hope Community Kitchen",
            "taker_type": TakerType.community_kitchen,
            "contact_phone": "+91-98450-20001",
            "address": "100 Feet Road, Indiranagar, Bengaluru",
            "latitude": 12.9784,
            "longitude": 77.6408,
            "service_radius_km": 20.0,
            "typical_beneficiaries": 60,
            "max_capacity_meals": 80,
            "accepted_categories": [],
            "accepts_veg": True,
            "accepts_non_veg": True,
        },
        {
            "email": "shelter@fairfood.org",
            "password": "Taker123!",
            "full_name": "Karthik Rao",
            "organization_name": "Mercy Night Shelter",
            "taker_type": TakerType.shelter,
            "contact_phone": "+91-98450-20002",
            "address": "Broadway Road, Shivajinagar, Bengaluru",
            "latitude": 12.9857,
            "longitude": 77.6057,
            "service_radius_km": 15.0,
            "typical_beneficiaries": 45,
            "max_capacity_meals": 60,
            "accepted_categories": [],
            "accepts_veg": True,
            "accepts_non_veg": False,
        },
        {
            "email": "care@fairfood.org",
            "password": "Taker123!",
            "full_name": "Ananya Iyer",
            "organization_name": "Care & Share NGO",
            "taker_type": TakerType.ngo,
            "contact_phone": "+91-98450-20003",
            "address": "4th Block, Jayanagar, Bengaluru",
            "latitude": 12.9279,
            "longitude": 77.5835,
            "service_radius_km": 25.0,
            "typical_beneficiaries": 75,
            "max_capacity_meals": 100,
            "accepted_categories": [],
            "accepts_veg": True,
            "accepts_non_veg": True,
        },
    ],
}


PLACEHOLDER_HASH_MARKER = "DEMO_PLACEHOLDER_SALT"


def _ensure_real_password(user: User, plain_password: str) -> None:
    if PLACEHOLDER_HASH_MARKER in user.password_hash:
        user.password_hash = hash_password(plain_password)


def seed_database(db: Session) -> dict[str, int]:
    """Idempotently populate singleton EngineConfig, demo accounts, and initial sample batches."""
    created_users = 0
    created_batches = 0

    config = engine_repo.get_or_create_engine_config(db)

    admin_email, admin_pw, admin_name = DEMO_ACCOUNTS["admin"]
    admin_user = user_repo.get_user_by_email(db, admin_email)
    if admin_user is None:
        user_repo.create_user(
            db,
            User(
                email=admin_email,
                password_hash=hash_password(admin_pw),
                full_name=admin_name,
                role=UserRole.admin,
                is_active=True,
            ),
        )
        created_users += 1
    else:
        _ensure_real_password(admin_user, admin_pw)

    provider_profiles: list[ProviderProfile] = []
    for item in DEMO_ACCOUNTS["providers"]:
        user = user_repo.get_user_by_email(db, item["email"])
        if user is None:
            user = user_repo.create_user(
                db,
                User(
                    email=item["email"],
                    password_hash=hash_password(item["password"]),
                    full_name=item["full_name"],
                    role=UserRole.provider,
                    is_active=True,
                ),
            )
            profile = user_repo.create_provider_profile(
                db,
                ProviderProfile(
                    user_id=user.id,
                    organization_name=item["organization_name"],
                    provider_type=item["provider_type"],
                    contact_phone=item["contact_phone"],
                    address=item["address"],
                    latitude=item["latitude"],
                    longitude=item["longitude"],
                ),
            )
            created_users += 1
        else:
            _ensure_real_password(user, item["password"])
            profile = user_repo.get_provider_by_user_id(db, user.id)
        if profile is not None:
            provider_profiles.append(profile)

    for item in DEMO_ACCOUNTS["takers"]:
        user = user_repo.get_user_by_email(db, item["email"])
        if user is None:
            user = user_repo.create_user(
                db,
                User(
                    email=item["email"],
                    password_hash=hash_password(item["password"]),
                    full_name=item["full_name"],
                    role=UserRole.taker,
                    is_active=True,
                ),
            )
            user_repo.create_taker_profile(
                db,
                TakerProfile(
                    user_id=user.id,
                    organization_name=item["organization_name"],
                    taker_type=item["taker_type"],
                    contact_phone=item["contact_phone"],
                    address=item["address"],
                    latitude=item["latitude"],
                    longitude=item["longitude"],
                    service_radius_km=item["service_radius_km"],
                    typical_beneficiaries=item["typical_beneficiaries"],
                    max_capacity_meals=item["max_capacity_meals"],
                    accepted_categories=list(item["accepted_categories"]),
                    accepts_veg=item["accepts_veg"],
                    accepts_non_veg=item["accepts_non_veg"],
                    is_verified=True,
                ),
            )
            created_users += 1
        else:
            _ensure_real_password(user, item["password"])

    if batch_repo.count_batches(db) == 0 and len(provider_profiles) >= 2:
        now = utcnow()
        window_end = now + timedelta(minutes=config.request_window_minutes)

        batch_repo.create_batch(
            db,
            FoodBatch(
                provider_id=provider_profiles[0].id,
                title="Buffet Surplus — Veg Pulao & Paneer Curry",
                category="cooked_meals",
                dietary_type=DietaryType.veg,
                total_quantity=60,
                remaining_quantity=60,
                prepared_at=now - timedelta(minutes=20),
                pickup_end=now + timedelta(hours=3),
                request_window_ends_at=window_end,
                pickup_address=provider_profiles[0].address,
                latitude=provider_profiles[0].latitude,
                longitude=provider_profiles[0].longitude,
                description="Freshly packed hotel lunch surplus in sealed food-grade trays.",
                handling_notes="Keep warm; consume within 4 hours.",
                safety_confirmed=True,
                auto_allocate_paused=False,
                status=BatchStatus.open,
            ),
        )
        batch_repo.create_batch(
            db,
            FoodBatch(
                provider_id=provider_profiles[1].id,
                title="Canteen Surplus — Mixed Meal Boxes",
                category="cooked_meals",
                dietary_type=DietaryType.mixed,
                total_quantity=45,
                remaining_quantity=45,
                prepared_at=now - timedelta(minutes=15),
                pickup_end=now + timedelta(hours=2, minutes=30),
                request_window_ends_at=window_end,
                pickup_address=provider_profiles[1].address,
                latitude=provider_profiles[1].latitude,
                longitude=provider_profiles[1].longitude,
                description="Assorted veg and non-veg boxed lunches from corporate canteen.",
                handling_notes="Bring insulated crates.",
                safety_confirmed=True,
                auto_allocate_paused=False,
                status=BatchStatus.open,
            ),
        )
        created_batches = 2

        log_audit(
            db,
            action="system.seeded",
            target_type="system",
            reason="Initial demo seed completed",
            details={"created_users": created_users, "created_batches": created_batches},
        )

    db.commit()
    return {"created_users": created_users, "created_batches": created_batches}
