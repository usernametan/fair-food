"""Provider Portal API tests: batch publishing, privacy boundaries, and notifications."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import BatchRequest, UrgencyLevel
from repo import batch_repo
from service.allocator import allocate_batch_requests
from service.notifications import create_notification
from tests.conftest import FORBIDDEN_ENGINE_KEYS, collect_keys


def _register_provider_and_taker(client: TestClient):
    prov = client.post(
        "/api/v1/auth/register",
        json={
            "email": "prov_api@example.com",
            "password": "Password123!",
            "full_name": "Chef Provider",
            "role": "provider",
            "organization_name": "Royal Kitchen",
            "provider_type": "restaurant",
            "contact_phone": "9000011111",
            "address": "Church Street",
            "latitude": 12.975,
            "longitude": 77.605,
        },
    ).json()
    taker = client.post(
        "/api/v1/auth/register",
        json={
            "email": "taker_api@example.com",
            "password": "Password123!",
            "full_name": "Taker One",
            "role": "taker",
            "organization_name": "Sunrise NGO",
            "taker_type": "ngo",
            "contact_phone": "9000022222",
            "latitude": 12.980,
            "longitude": 77.605,
            "service_radius_km": 15.0,
            "max_capacity_meals": 80,
        },
    ).json()
    return prov, taker


def test_provider_batch_validation_rbac_and_privacy(
    client: TestClient, db_session: Session
) -> None:
    prov, taker = _register_provider_and_taker(client)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t_hdr = {"Authorization": f"Bearer {taker['access_token']}"}

    # Taker cannot access provider routes
    assert client.get("/api/v1/provider/batches", headers=t_hdr).status_code == 403
    assert client.get("/api/v1/provider/batches").status_code == 401

    now = utcnow()
    # Unconfirmed safety -> 400
    assert (
        client.post(
            "/api/v1/provider/batches",
            headers=p_hdr,
            json={
                "title": "Unsafe Food",
                "dietary_type": "veg",
                "total_quantity": 40,
                "prepared_at": (now - timedelta(minutes=10)).isoformat(),
                "pickup_end": (now + timedelta(hours=2)).isoformat(),
                "pickup_address": "Church Street",
                "latitude": 12.975,
                "longitude": 77.605,
                "safety_confirmed": False,
            },
        ).status_code
        == 400
    )

    # Past pickup_end -> 400
    assert (
        client.post(
            "/api/v1/provider/batches",
            headers=p_hdr,
            json={
                "title": "Expired Batch",
                "dietary_type": "veg",
                "total_quantity": 40,
                "prepared_at": (now - timedelta(hours=2)).isoformat(),
                "pickup_end": (now - timedelta(minutes=5)).isoformat(),
                "pickup_address": "Church Street",
                "latitude": 12.975,
                "longitude": 77.605,
                "safety_confirmed": True,
            },
        ).status_code
        == 400
    )

    # Blank title -> 422
    assert (
        client.post(
            "/api/v1/provider/batches",
            headers=p_hdr,
            json={
                "title": "   ",
                "dietary_type": "veg",
                "total_quantity": 40,
                "prepared_at": (now - timedelta(minutes=5)).isoformat(),
                "pickup_end": (now + timedelta(hours=2)).isoformat(),
                "pickup_address": "Church Street",
                "latitude": 12.975,
                "longitude": 77.605,
                "safety_confirmed": True,
            },
        ).status_code
        == 422
    )

    # Valid batch creation broadcasts sanitized batch.created over /ws
    with client.websocket_connect("/ws") as ws:
        resp = client.post(
            "/api/v1/provider/batches",
            headers=p_hdr,
            json={
                "title": "Fresh Veg Thali",
                "category": "cooked_meals",
                "dietary_type": "veg",
                "total_quantity": 50,
                "prepared_at": (now - timedelta(minutes=10)).isoformat(),
                "pickup_end": (now + timedelta(hours=2)).isoformat(),
                "pickup_address": "Church Street",
                "latitude": 12.975,
                "longitude": 77.605,
                "safety_confirmed": True,
            },
        )
        assert resp.status_code == 201
        batch_id = resp.json()["id"]
        assert collect_keys(resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)

        ws_msg = ws.receive_json()
        assert ws_msg["event"] == "batch.created" and ws_msg["batch_id"] == batch_id
        assert collect_keys(ws_msg).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # While open, provider sees ONLY request_count and NO applicant names
    batch_repo.create_batch_request(
        db_session,
        BatchRequest(
            batch_id=batch_id,
            taker_id=taker["user"]["taker_profile"]["id"],
            requested_meals=50,
            urgency_level=UrgencyLevel.immediate,
            needed_by=now + timedelta(hours=1),
        ),
    )
    db_session.commit()

    open_list = client.get("/api/v1/provider/batches", headers=p_hdr).json()
    assert len(open_list) == 1
    assert open_list[0]["request_count"] == 1
    assert open_list[0]["assigned_allocations"] == []
    assert "Sunrise NGO" not in str(open_list)
    assert collect_keys(open_list).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # After allocation, provider sees assigned taker org/phone but NEVER pickup_code or scores
    allocate_batch_requests(db_session, batch_id, now=now)
    after_list = client.get("/api/v1/provider/batches", headers=p_hdr).json()
    assert len(after_list[0]["assigned_allocations"]) == 1
    assert after_list[0]["assigned_allocations"][0]["taker_organization"] == "Sunrise NGO"
    assert "pickup_code" not in collect_keys(after_list)
    assert collect_keys(after_list).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Provider notifications
    create_notification(
        db_session,
        user_id=prov["user"]["id"],
        title="Test Notice",
        body="Body",
        notif_type="info",
    )
    db_session.commit()
    notifs = client.get("/api/v1/provider/notifications", headers=p_hdr)
    assert notifs.status_code == 200 and len(notifs.json()) >= 1
