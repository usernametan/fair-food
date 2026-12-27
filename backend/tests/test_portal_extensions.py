"""Contract & privacy boundary tests for all extended Provider and Taker portal endpoints."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import User
from service.allocator import allocate_batch_requests
from tests.conftest import FORBIDDEN_ENGINE_KEYS, collect_keys


def _register_pair(client: TestClient):
    prov = client.post(
        "/api/v1/auth/register",
        json={
            "email": "ext_prov@example.com",
            "password": "Password123!",
            "full_name": "Ext Chef",
            "role": "provider",
            "organization_name": "Ext Kitchen",
            "provider_type": "caterer",
            "contact_phone": "9800000001",
            "address": "10 MG Road, Bengaluru",
            "latitude": 12.975,
            "longitude": 77.605,
        },
    ).json()
    taker = client.post(
        "/api/v1/auth/register",
        json={
            "email": "ext_taker@example.com",
            "password": "Password123!",
            "full_name": "Ext NGO Lead",
            "role": "taker",
            "organization_name": "Ext Care NGO",
            "taker_type": "ngo",
            "contact_phone": "9800000002",
            "address": "20 Indiranagar, Bengaluru",
            "latitude": 12.978,
            "longitude": 77.630,
            "service_radius_km": 20.0,
            "max_capacity_meals": 100,
            "accepts_veg": True,
            "accepts_non_veg": True,
        },
    ).json()
    return prov, taker


def test_extended_portal_endpoints_and_privacy(
    client: TestClient, db_session: Session, admin_user: User
) -> None:
    _ = admin_user
    prov, taker = _register_pair(client)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t_hdr = {"Authorization": f"Bearer {taker['access_token']}"}

    now = utcnow()
    # Save draft batch (hidden from taker feed), then publish via PUT
    draft_resp = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Draft Paneer Rice",
            "category": "cooked_meals",
            "dietary_type": "veg",
            "total_quantity": 40,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "10 MG Road, Bengaluru",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": False,
            "save_as_draft": True,
        },
    )
    assert draft_resp.status_code == 201, draft_resp.text
    batch_id = draft_resp.json()["id"]
    assert draft_resp.json()["status"] == "draft"
    assert client.get("/api/v1/taker/feed", headers=t_hdr).json() == []

    pub_resp = client.put(
        f"/api/v1/provider/batches/{batch_id}",
        headers=p_hdr,
        json={"safety_confirmed": True, "publish": True},
    )
    assert pub_resp.status_code == 200
    assert pub_resp.json()["status"] == "open"

    # Filtered provider batches & taker feed
    assert len(client.get("/api/v1/provider/batches?status=open&search=paneer", headers=p_hdr).json()) == 1
    feed = client.get("/api/v1/taker/feed?diet=veg&sort=nearest&search=paneer", headers=t_hdr).json()
    assert len(feed) == 1
    assert feed[0]["batch_id"] == batch_id
    assert collect_keys(feed).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Taker batch detail & request
    detail = client.get(f"/api/v1/taker/batches/{batch_id}", headers=t_hdr)
    assert detail.status_code == 200
    assert collect_keys(detail.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)
    assert (
        client.post(
            f"/api/v1/taker/batches/{batch_id}/request",
            headers=t_hdr,
            json={"requested_meals": 40, "urgency_level": "immediate", "needed_within_hours": 1.0},
        ).status_code
        == 201
    )

    # Open batch detail hides requester identity from provider
    p_detail = client.get(f"/api/v1/provider/batches/{batch_id}", headers=p_hdr).json()
    assert p_detail["request_count"] == 1
    assert "Ext Care NGO" not in str(p_detail)
    assert collect_keys(p_detail).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Allocate & verify OTP gating on /taker/pickups and /provider/allocations
    allocs = allocate_batch_requests(db_session, batch_id, commit=True)
    assert len(allocs) == 1
    alloc_id = allocs[0].id

    t_pickups_pre = client.get("/api/v1/taker/pickups", headers=t_hdr).json()
    assert t_pickups_pre[0]["pickup_code"] is None
    assert collect_keys(t_pickups_pre).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    p_allocs = client.get("/api/v1/provider/allocations", headers=p_hdr).json()
    assert len(p_allocs) == 1
    assert "pickup_code" not in collect_keys(p_allocs)
    assert collect_keys(p_allocs).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Confirm, assign coordinator, verify team CRUD
    t_member = client.post(
        "/api/v1/taker/team",
        headers=t_hdr,
        json={"full_name": "Volunteer Sam", "email": "sam@ext.org", "phone": "999", "role": "pickup_coordinator"},
    )
    assert t_member.status_code == 201
    member_id = t_member.json()["id"]
    assert len(client.get("/api/v1/taker/team", headers=t_hdr).json()) == 1

    confirmed = client.post(f"/api/v1/taker/allocations/{alloc_id}/confirm", headers=t_hdr).json()
    otp = confirmed["pickup_code"]
    assert otp is not None and len(otp) == 4
    assert (
        client.post(
            f"/api/v1/taker/allocations/{alloc_id}/coordinator",
            headers=t_hdr,
            json={"coordinator_name": "Volunteer Sam"},
        ).status_code
        == 200
    )
    assert client.delete(f"/api/v1/taker/team/{member_id}", headers=t_hdr).status_code == 204

    # Handover, receipt, feedback lists
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc_id}/handover",
            headers=p_hdr,
            json={"pickup_code": otp, "collected_meals": 40},
        ).status_code
        == 200
    )
    receipt = client.get(f"/api/v1/provider/allocations/{alloc_id}/receipt", headers=p_hdr)
    assert receipt.status_code == 200
    assert receipt.json()["otp_verified"] is True

    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc_id}/feedback",
            headers=p_hdr,
            json={"punctuality_rating": 5, "communication_rating": 5, "comment": "On time"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/taker/allocations/{alloc_id}/feedback",
            headers=t_hdr,
            json={
                "freshness_rating": 5,
                "quality_rating": 5,
                "packaging_rating": 5,
                "accuracy_rating": 5,
                "comment": "Great",
            },
        ).status_code
        == 201
    )
    assert len(client.get("/api/v1/provider/feedback", headers=p_hdr).json()) == 1
    assert len(client.get("/api/v1/taker/feedback", headers=t_hdr).json()) == 1

    # Dashboards, analytics, insights, requests, history & CSV exports
    for path in (
        "/api/v1/provider/dashboard",
        "/api/v1/provider/analytics",
        "/api/v1/provider/history",
        "/api/v1/provider/profile",
    ):
        resp = client.get(path, headers=p_hdr)
        assert resp.status_code == 200, f"{path}: {resp.text}"
        assert collect_keys(resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    for path in (
        "/api/v1/taker/dashboard",
        "/api/v1/taker/insights",
        "/api/v1/taker/requests",
        "/api/v1/taker/history",
        "/api/v1/taker/profile",
    ):
        resp = client.get(path, headers=t_hdr)
        assert resp.status_code == 200, f"{path}: {resp.text}"
        assert collect_keys(resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    p_csv = client.get("/api/v1/provider/history/export", headers=p_hdr)
    assert p_csv.status_code == 200 and "text/csv" in p_csv.headers["content-type"]
    t_csv = client.get("/api/v1/taker/history/export", headers=t_hdr)
    assert t_csv.status_code == 200 and "text/csv" in t_csv.headers["content-type"]

    # Profile updates
    assert (
        client.put(
            "/api/v1/provider/profile",
            headers=p_hdr,
            json={"organization_name": "Ext Kitchen Prime"},
        ).json()["organization_name"]
        == "Ext Kitchen Prime"
    )
    assert (
        client.put(
            "/api/v1/taker/profile",
            headers=t_hdr,
            json={"accepts_veg": False, "accepts_non_veg": False},
        ).status_code
        == 422
    )

    # Image upload validation
    bad_upload = client.post(
        "/api/v1/provider/uploads/image",
        headers=p_hdr,
        files={"file": ("note.txt", b"hello", "text/plain")},
    )
    assert bad_upload.status_code == 400
    ok_upload = client.post(
        "/api/v1/provider/uploads/image",
        headers=p_hdr,
        files={"file": ("meal.png", b"\x89PNG\r\n\x1a\n", "image/png")},
    )
    assert ok_upload.status_code == 201 and ok_upload.json()["url"].startswith("/uploads/")

    # Notifications read-all, support tickets, and password change
    assert client.post("/api/v1/provider/notifications/read-all", headers=p_hdr).status_code == 200
    assert client.post("/api/v1/taker/notifications/read-all", headers=t_hdr).status_code == 200
    assert (
        client.post(
            "/api/v1/provider/support/tickets",
            headers=p_hdr,
            json={"subject": "Help", "category": "support", "message": "Testing"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/taker/support/tickets",
            headers=t_hdr,
            json={"subject": "Pickup", "category": "pickup", "message": "Question"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/provider/account/change-password",
            headers=p_hdr,
            json={"current_password": "WrongPassword!", "new_password": "NewPassword123!"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/v1/provider/account/change-password",
            headers=p_hdr,
            json={"current_password": "Password123!", "new_password": "NewPassword123!"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "email": "ext_prov@example.com",
                "password": "NewPassword123!",
                "expected_role": "provider",
            },
        ).status_code
        == 200
    )


def test_provider_cancel_batch_and_bodyless_no_show(
    client: TestClient, db_session: Session
) -> None:
    prov, taker = _register_pair(client)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t_hdr = {"Authorization": f"Bearer {taker['access_token']}"}
    now = utcnow()

    batch_id = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Cancelable Meals",
            "dietary_type": "veg",
            "total_quantity": 25,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "10 MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()["id"]
    client.post(
        f"/api/v1/taker/batches/{batch_id}/request",
        headers=t_hdr,
        json={"requested_meals": 25, "urgency_level": "soon", "needed_within_hours": 2.0},
    )
    allocs = allocate_batch_requests(db_session, batch_id, commit=True)
    assert len(allocs) == 1
    alloc_id = allocs[0].id

    # Bodyless no-show returns 200 (not 422)
    ns_resp = client.post(f"/api/v1/provider/allocations/{alloc_id}/no-show", headers=p_hdr)
    assert ns_resp.status_code == 200

    # Provider cancel returns 200 and updates status to cancelled
    cancel_resp = client.post(f"/api/v1/provider/batches/{batch_id}/cancel", headers=p_hdr)
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"
