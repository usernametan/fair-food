"""Taker Portal API tests: eligibility-filtered feed, requests, confirmation, and feedback."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import FoodBatch
from service.allocator import allocate_batch_requests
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


def test_taker_request_submission_validation_ws_and_activity(
    client: TestClient, db_session: Session
) -> None:
    prov, veg_taker, all_taker = _register_taker_fixtures(client)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    veg_hdr = {"Authorization": f"Bearer {veg_taker['access_token']}"}
    all_hdr = {"Authorization": f"Bearer {all_taker['access_token']}"}

    now = utcnow()
    veg_batch = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Veg Pulao Trays",
            "dietary_type": "veg",
            "total_quantity": 50,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()

    mixed_batch = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Mixed Dinner Boxes",
            "dietary_type": "mixed",
            "total_quantity": 40,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()

    # Non-existent batch -> 404
    missing_resp = client.post(
        "/api/v1/taker/batches/99999/request",
        headers=veg_hdr,
        json={"requested_meals": 20, "urgency_level": "immediate", "needed_within_hours": 1.5},
    )
    assert missing_resp.status_code == 404

    # Ineligible dietary request -> 400
    ineligible_resp = client.post(
        f"/api/v1/taker/batches/{mixed_batch['id']}/request",
        headers=veg_hdr,
        json={"requested_meals": 20, "urgency_level": "soon", "needed_within_hours": 2.0},
    )
    assert ineligible_resp.status_code == 400
    assert "Not eligible" in ineligible_resp.json()["detail"]

    # Valid request + WebSocket event verification (no engine keys or taker identity)
    with client.websocket_connect("/ws") as ws:
        req_resp = client.post(
            f"/api/v1/taker/batches/{veg_batch['id']}/request",
            headers=veg_hdr,
            json={
                "requested_meals": 35,
                "urgency_level": "immediate",
                "needed_within_hours": 1.0,
                "notes": "Evening shelter dinner",
            },
        )
        assert req_resp.status_code == 201, req_resp.text
        req_data = req_resp.json()
        assert req_data["batch_id"] == veg_batch["id"]
        assert req_data["requested_meals"] == 35
        assert req_data["status"] == "pending"
        assert collect_keys(req_data).isdisjoint(FORBIDDEN_ENGINE_KEYS)

        ws_msg = ws.receive_json()
        assert ws_msg["event"] == "request.created"
        assert ws_msg["batch_id"] == veg_batch["id"]
        assert ws_msg["request_count"] == 1
        assert set(ws_msg.keys()) == {"event", "timestamp", "batch_id", "request_count"}
        assert collect_keys(ws_msg).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Duplicate request -> 409
    dup_resp = client.post(
        f"/api/v1/taker/batches/{veg_batch['id']}/request",
        headers=veg_hdr,
        json={"requested_meals": 15, "urgency_level": "soon", "needed_within_hours": 2.0},
    )
    assert dup_resp.status_code == 409

    # Feed now shows taker's own request metadata
    feed_after = client.get("/api/v1/taker/feed", headers=veg_hdr).json()
    assert len(feed_after) == 1
    assert feed_after[0]["own_request_status"] == "pending"
    assert feed_after[0]["own_request_id"] == req_data["id"]
    assert feed_after[0]["own_requested_meals"] == 35

    # Close request window -> new request rejected with 400
    batch_row = db_session.get(FoodBatch, veg_batch["id"])
    assert batch_row is not None
    batch_row.request_window_ends_at = utcnow() - timedelta(minutes=1)
    db_session.commit()

    closed_resp = client.post(
        f"/api/v1/taker/batches/{veg_batch['id']}/request",
        headers=all_hdr,
        json={"requested_meals": 20, "urgency_level": "soon", "needed_within_hours": 2.0},
    )
    assert closed_resp.status_code == 400
    assert "closed" in closed_resp.json()["detail"].lower()

    # Run allocator -> taker activity shows allocation awaiting confirmation with OTP hidden
    allocs = allocate_batch_requests(db_session, veg_batch["id"], commit=True)
    assert len(allocs) == 1

    activity_resp = client.get("/api/v1/taker/my-activity", headers=veg_hdr)
    assert activity_resp.status_code == 200
    activity = activity_resp.json()
    assert len(activity["requests"]) == 1
    assert activity["requests"][0]["status"] == "allocated"
    assert len(activity["allocations"]) == 1
    alloc_item = activity["allocations"][0]
    assert alloc_item["status"] == "awaiting_confirmation"
    assert alloc_item["allocated_meals"] == 35
    assert alloc_item["pickup_code"] is None
    assert alloc_item["provider_contact_phone"] == "9000033333"
    assert collect_keys(activity).isdisjoint(FORBIDDEN_ENGINE_KEYS)
