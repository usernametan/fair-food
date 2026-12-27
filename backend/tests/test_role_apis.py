"""Role API privacy boundary tests (zero engine leaks over REST & WS, OTP lockout, guards)."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient

from database import utcnow
from models import User
from tests.conftest import FORBIDDEN_ENGINE_KEYS, collect_keys


def _setup_users(client: TestClient, admin_user: User):
    prov = client.post(
        "/api/v1/auth/register",
        json={
            "email": "prov_p5@example.com",
            "password": "Password123!",
            "full_name": "Chef P5",
            "role": "provider",
            "organization_name": "Royal Kitchen",
            "provider_type": "restaurant",
            "contact_phone": "9000011111",
            "address": "Church Street",
            "latitude": 12.975,
            "longitude": 77.605,
        },
    ).json()
    t1 = client.post(
        "/api/v1/auth/register",
        json={
            "email": "taker1_p5@example.com",
            "password": "Password123!",
            "full_name": "Taker One",
            "role": "taker",
            "organization_name": "Sunrise NGO",
            "taker_type": "ngo",
            "latitude": 12.980,
            "longitude": 77.605,
            "service_radius_km": 15.0,
            "max_capacity_meals": 80,
        },
    ).json()
    t2 = client.post(
        "/api/v1/auth/register",
        json={
            "email": "taker2_p5@example.com",
            "password": "Password123!",
            "full_name": "Taker Two",
            "role": "taker",
            "organization_name": "Moonlight Shelter",
            "taker_type": "shelter",
            "latitude": 12.981,
            "longitude": 77.620,
            "service_radius_km": 15.0,
            "max_capacity_meals": 80,
        },
    ).json()
    admin = client.post(
        "/api/v1/auth/login",
        json={"email": admin_user.email, "password": "AdminPass123!", "expected_role": "admin"},
    ).json()
    return prov, t1, t2, admin


def test_role_isolation_and_zero_engine_leaks_rest_and_ws(
    client: TestClient, admin_user: User
) -> None:
    prov, t1, t2, admin = _setup_users(client, admin_user)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t1_hdr = {"Authorization": f"Bearer {t1['access_token']}"}
    t2_hdr = {"Authorization": f"Bearer {t2['access_token']}"}
    a_hdr = {"Authorization": f"Bearer {admin['access_token']}"}

    assert client.get("/api/v1/admin/live", headers=p_hdr).status_code == 403
    assert client.get("/api/v1/admin/live", headers=t1_hdr).status_code == 403
    assert client.get("/api/v1/provider/batches", headers=t1_hdr).status_code == 403
    assert client.get("/api/v1/taker/feed", headers=p_hdr).status_code == 403

    now = utcnow()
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

    with client.websocket_connect("/ws") as ws:
        ws.send_text("ping")
        assert ws.receive_json() == {"event": "pong"}

        batch_resp = client.post(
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
        assert batch_resp.status_code == 201
        batch_id = batch_resp.json()["id"]

        ws_created = ws.receive_json()
        assert ws_created["event"] == "batch.created"
        assert collect_keys(ws_created).isdisjoint(FORBIDDEN_ENGINE_KEYS)

        feed = client.get("/api/v1/taker/feed", headers=t1_hdr).json()
        assert len(feed) == 1 and collect_keys(feed).isdisjoint(FORBIDDEN_ENGINE_KEYS)

        assert (
            client.post(
                f"/api/v1/taker/batches/{batch_id}/request",
                headers=t1_hdr,
                json={"requested_meals": 30, "urgency_level": "immediate", "needed_within_hours": 1.0},
            ).status_code
            == 201
        )
        assert ws.receive_json()["event"] == "request.created"

        assert (
            client.post(
                f"/api/v1/taker/batches/{batch_id}/request",
                headers=t1_hdr,
                json={"requested_meals": 20, "urgency_level": "soon", "needed_within_hours": 2.0},
            ).status_code
            == 409
        )

        assert (
            client.post(
                f"/api/v1/taker/batches/{batch_id}/request",
                headers=t2_hdr,
                json={"requested_meals": 30, "urgency_level": "soon", "needed_within_hours": 2.0},
            ).status_code
            == 201
        )
        assert ws.receive_json()["event"] == "request.created"

        prov_open = client.get("/api/v1/provider/batches", headers=p_hdr).json()
        assert prov_open[0]["request_count"] == 2
        assert prov_open[0]["assigned_allocations"] == []
        assert "Sunrise NGO" not in str(prov_open)
        assert "Moonlight Shelter" not in str(prov_open)
        assert collect_keys(prov_open).isdisjoint(FORBIDDEN_ENGINE_KEYS)

        alloc_resp = client.post(f"/api/v1/admin/batches/{batch_id}/force-allocate", headers=a_hdr)
        assert alloc_resp.status_code == 200
        assert alloc_resp.json()["allocations"][0]["priority_score"] is not None

        ws_alloc = ws.receive_json()
        assert ws_alloc["event"] == "batch.allocated"
        assert collect_keys(ws_alloc).isdisjoint(FORBIDDEN_ENGINE_KEYS)
        assert "pickup_code" not in ws_alloc

    prov_after = client.get("/api/v1/provider/batches", headers=p_hdr).json()
    assert len(prov_after[0]["assigned_allocations"]) >= 1
    assert collect_keys(prov_after).isdisjoint(FORBIDDEN_ENGINE_KEYS)
    assert "pickup_code" not in collect_keys(prov_after)

    t1_act = client.get("/api/v1/taker/my-activity", headers=t1_hdr).json()
    assert collect_keys(t1_act).isdisjoint(FORBIDDEN_ENGINE_KEYS)
    assert "Moonlight Shelter" not in str(t1_act)
    alloc_id = t1_act["allocations"][0]["id"]
    assert t1_act["allocations"][0]["pickup_code"] is None

    confirmed = client.post(f"/api/v1/taker/allocations/{alloc_id}/confirm", headers=t1_hdr)
    assert confirmed.status_code == 200
    assert len(confirmed.json()["pickup_code"]) == 4
    assert collect_keys(confirmed.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)


def test_otp_lockout_and_over_allocation_guards(client: TestClient, admin_user: User) -> None:
    prov, t1, t2, admin = _setup_users(client, admin_user)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t1_hdr = {"Authorization": f"Bearer {t1['access_token']}"}
    a_hdr = {"Authorization": f"Bearer {admin['access_token']}"}

    now = utcnow()
    batch_id = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "OTP Test Batch",
            "dietary_type": "veg",
            "total_quantity": 30,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()["id"]
    t1_pid = t1["user"]["taker_profile"]["id"]
    t2_pid = t2["user"]["taker_profile"]["id"]

    assert (
        client.post(
            f"/api/v1/admin/batches/{batch_id}/manual-assign",
            headers=a_hdr,
            json={"taker_id": t1_pid, "allocated_meals": 31, "reason": "Too many"},
        ).status_code
        == 400
    )

    alloc_id = client.post(
        f"/api/v1/admin/batches/{batch_id}/manual-assign",
        headers=a_hdr,
        json={"taker_id": t1_pid, "allocated_meals": 20, "reason": "Manual"},
    ).json()["id"]

    assert (
        client.patch(
            f"/api/v1/admin/allocations/{alloc_id}/override",
            headers=a_hdr,
            json={"allocated_meals": 35, "reason": "Over"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/v1/admin/batches/{batch_id}/manual-assign",
            headers=a_hdr,
            json={"taker_id": t2_pid, "allocated_meals": 11, "reason": "Over second"},
        ).status_code
        == 400
    )

    real_otp = client.post(
        f"/api/v1/taker/allocations/{alloc_id}/confirm", headers=t1_hdr
    ).json()["pickup_code"]
    wrong_otp = "0000" if real_otp != "0000" else "9999"

    for _ in range(4):
        assert (
            client.post(
                f"/api/v1/provider/allocations/{alloc_id}/handover",
                headers=p_hdr,
                json={"pickup_code": wrong_otp, "collected_meals": 20},
            ).status_code
            == 400
        )

    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc_id}/handover",
            headers=p_hdr,
            json={"pickup_code": wrong_otp, "collected_meals": 20},
        ).status_code
        == 429
    )
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc_id}/handover",
            headers=p_hdr,
            json={"pickup_code": real_otp, "collected_meals": 20},
        ).status_code
        == 429
    )
