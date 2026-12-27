"""Taker Portal API tests: eligibility-filtered feed, requests, confirmation, and feedback."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from service.notifications import create_notification
from tests.conftest import FORBIDDEN_ENGINE_KEYS, collect_keys


def _register_taker_fixtures(client: TestClient):
    prov = client.post(
        "/api/v1/auth/register",
        json={
            "email": "prov_taker_api@example.com",
            "password": "Password123!",
            "full_name": "Hotel Chef",
            "role": "provider",
            "organization_name": "Grand Hotel",
            "provider_type": "hotel",
            "contact_phone": "9000033333",
            "address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
        },
    ).json()
    veg_taker = client.post(
        "/api/v1/auth/register",
        json={
            "email": "veg_taker@example.com",
            "password": "Password123!",
            "full_name": "Veg Volunteer",
            "role": "taker",
            "organization_name": "Mercy Veg Shelter",
            "taker_type": "shelter",
            "latitude": 12.980,
            "longitude": 77.608,
            "service_radius_km": 10.0,
            "max_capacity_meals": 60,
            "accepts_veg": True,
            "accepts_non_veg": False,
        },
    ).json()
    all_taker = client.post(
        "/api/v1/auth/register",
        json={
            "email": "all_taker@example.com",
            "password": "Password123!",
            "full_name": "All Volunteer",
            "role": "taker",
            "organization_name": "Hope Kitchen",
            "taker_type": "community_kitchen",
            "latitude": 12.978,
            "longitude": 77.612,
            "service_radius_km": 15.0,
            "max_capacity_meals": 100,
            "accepts_veg": True,
            "accepts_non_veg": True,
        },
    ).json()
    return prov, veg_taker, all_taker


def test_taker_feed_eligibility_filtering_rbac_and_notifications(
    client: TestClient, db_session: Session
) -> None:
    prov, veg_taker, all_taker = _register_taker_fixtures(client)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    veg_hdr = {"Authorization": f"Bearer {veg_taker['access_token']}"}
    all_hdr = {"Authorization": f"Bearer {all_taker['access_token']}"}

    # Provider blocked from taker routes
    assert client.get("/api/v1/taker/feed", headers=p_hdr).status_code == 403
    assert client.get("/api/v1/taker/feed").status_code == 401

    now = utcnow()
    # Nearby veg batch
    veg_batch = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Nearby Veg Curry",
            "dietary_type": "veg",
            "total_quantity": 40,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()

    # Nearby mixed batch (veg-only taker should NOT see this)
    client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Nearby Mixed Boxes",
            "dietary_type": "mixed",
            "total_quantity": 45,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    )

    # Far-away veg batch outside service radius (>50km away)
    client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Far Veg Surplus",
            "dietary_type": "veg",
            "total_quantity": 30,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "Far City",
            "latitude": 13.600,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    )

    veg_feed = client.get("/api/v1/taker/feed", headers=veg_hdr).json()
    assert len(veg_feed) == 1
    assert veg_feed[0]["batch_id"] == veg_batch["id"]
    assert veg_feed[0]["distance_km"] >= 0.0 and veg_feed[0]["eta_minutes"] >= 0.0
    assert collect_keys(veg_feed).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    all_feed = client.get("/api/v1/taker/feed", headers=all_hdr).json()
    assert len(all_feed) == 2
    assert collect_keys(all_feed).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    create_notification(
        db_session,
        user_id=veg_taker["user"]["id"],
        title="Welcome Taker",
        body="Live feed active",
        notif_type="info",
    )
    db_session.commit()
    notifs = client.get("/api/v1/taker/notifications", headers=veg_hdr)
    assert notifs.status_code == 200 and len(notifs.json()) == 1
