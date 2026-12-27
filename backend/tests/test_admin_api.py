"""Admin Control Center API tests: RBAC, live overview KPIs, config, and overrides."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import User, UserRole
from security import hash_password
from service.allocator import allocate_batch_requests


def _setup_admin_provider_taker(client: TestClient, db_session: Session):
    admin = User(
        email="admin_ctrl@example.com",
        password_hash=hash_password("AdminPass123!"),
        full_name="Control Admin",
        role=UserRole.admin,
        is_active=True,
    )
    db_session.add(admin)
    db_session.commit()

    admin_login = client.post(
        "/api/v1/auth/login",
        json={
            "email": "admin_ctrl@example.com",
            "password": "AdminPass123!",
            "expected_role": "admin",
        },
    ).json()

    prov = client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin_test_prov@example.com",
            "password": "Password123!",
            "full_name": "Chef AdminTest",
            "role": "provider",
            "organization_name": "Royal Banquet",
            "provider_type": "hotel",
            "contact_phone": "9000044444",
            "address": "Brigade Road",
            "latitude": 12.972,
            "longitude": 77.608,
        },
    ).json()

    taker = client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin_test_taker@example.com",
            "password": "Password123!",
            "full_name": "NGO Lead",
            "role": "taker",
            "organization_name": "Care Mission",
            "taker_type": "ngo",
            "latitude": 12.976,
            "longitude": 77.611,
            "service_radius_km": 12.0,
            "max_capacity_meals": 80,
            "accepts_veg": True,
            "accepts_non_veg": True,
        },
    ).json()

    return admin_login, prov, taker


def test_admin_live_overview_rbac_kpis_scores_and_reported_issues(
    client: TestClient, db_session: Session
) -> None:
    admin_login, prov, taker = _setup_admin_provider_taker(client, db_session)
    a_hdr = {"Authorization": f"Bearer {admin_login['access_token']}"}
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t_hdr = {"Authorization": f"Bearer {taker['access_token']}"}

    # Unauthenticated and non-admin roles blocked
    assert client.get("/api/v1/admin/live").status_code == 401
    assert client.get("/api/v1/admin/live", headers=p_hdr).status_code == 403
    assert client.get("/api/v1/admin/live", headers=t_hdr).status_code == 403

    now = utcnow()
    batch = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Veg Biryani Surplus",
            "dietary_type": "veg",
            "total_quantity": 40,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "Brigade Road",
            "latitude": 12.972,
            "longitude": 77.608,
            "safety_confirmed": True,
        },
    ).json()

    assert (
        client.post(
            f"/api/v1/taker/batches/{batch['id']}/request",
            headers=t_hdr,
            json={
                "requested_meals": 40,
                "urgency_level": "immediate",
                "needed_within_hours": 1.0,
            },
        ).status_code
        == 201
    )

    allocs = allocate_batch_requests(db_session, batch["id"], commit=True)
    assert len(allocs) == 1
    alloc_id = allocs[0].id

    # Confirm, hand over, and report an issue in feedback
    confirmed = client.post(
        f"/api/v1/taker/allocations/{alloc_id}/confirm", headers=t_hdr
    ).json()
    otp = confirmed["pickup_code"]
    assert otp is not None

    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc_id}/handover",
            headers=p_hdr,
            json={"pickup_code": otp, "collected_meals": 40, "distributed_meals": 40},
        ).status_code
        == 200
    )

    assert (
        client.post(
            f"/api/v1/taker/allocations/{alloc_id}/feedback",
            headers=t_hdr,
            json={
                "freshness_rating": 4,
                "quality_rating": 4,
                "packaging_rating": 2,
                "accuracy_rating": 5,
                "comment": "One container lid was loose",
                "issue_reported": True,
            },
        ).status_code
        == 201
    )

    live_resp = client.get("/api/v1/admin/live", headers=a_hdr)
    assert live_resp.status_code == 200, live_resp.text
    live = live_resp.json()

    assert live["kpis"]["total_batches"] == 1
    assert live["kpis"]["open_batches"] == 0
    assert live["kpis"]["completed_allocations"] == 1
    assert live["kpis"]["total_meals_allocated"] == 40
    assert live["kpis"]["total_meals_collected"] == 40
    assert live["kpis"]["reported_issues_count"] == 1

    # Admin has full visibility into engine config, solver score breakdown, and OTP
    assert "weight_urgency" in live["engine_config"]
    assert "split_penalty_k" in live["engine_config"]

    assert len(live["batches"]) == 1
    batch_detail = live["batches"][0]
    assert len(batch_detail["requests"]) == 1
    assert len(batch_detail["allocations"]) == 1
    alloc_detail = batch_detail["allocations"][0]
    assert alloc_detail["pickup_code"] == otp
    assert alloc_detail["priority_score"] is not None
    assert alloc_detail["score_breakdown_json"] is not None

    assert len(live["providers"]) == 1
    assert live["providers"][0]["quality_score"] > 0
    assert live["providers"][0]["completed_donations"] == 1

    assert len(live["takers"]) == 1
    assert live["takers"][0]["reliability_score"] > 0
    assert live["takers"][0]["completed_pickups"] == 1

    assert len(live["reported_issues"]) == 1
    assert live["reported_issues"][0]["comment"] == "One container lid was loose"


def test_admin_engine_config_audit_logs_and_user_suspension(
    client: TestClient, db_session: Session
) -> None:
    admin_login, prov, taker = _setup_admin_provider_taker(client, db_session)
    a_hdr = {"Authorization": f"Bearer {admin_login['access_token']}"}
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t_hdr = {"Authorization": f"Bearer {taker['access_token']}"}

    # Non-admin RBAC checks
    assert client.get("/api/v1/admin/engine-config", headers=p_hdr).status_code == 403
    assert client.put("/api/v1/admin/engine-config", headers=t_hdr, json={}).status_code == 403
    assert client.get("/api/v1/admin/audit-logs", headers=p_hdr).status_code == 403
    assert client.get("/api/v1/admin/users", headers=t_hdr).status_code == 403

    # Read current engine config
    cfg_resp = client.get("/api/v1/admin/engine-config", headers=a_hdr)
    assert cfg_resp.status_code == 200
    orig_cfg = cfg_resp.json()
    assert orig_cfg["request_window_minutes"] == 10

    # Reject all-zero scoring weights -> 400
    zero_weights = client.put(
        "/api/v1/admin/engine-config",
        headers=a_hdr,
        json={
            "weight_urgency": 0.0,
            "weight_demand": 0.0,
            "weight_fairness": 0.0,
            "weight_travel": 0.0,
            "weight_quality": 0.0,
            "weight_reliability": 0.0,
            "reason": "Invalid all-zero test",
        },
    )
    assert zero_weights.status_code == 400

    # Valid update broadcasts sanitized engine_config.updated WS event
    with client.websocket_connect("/ws") as ws:
        upd_resp = client.put(
            "/api/v1/admin/engine-config",
            headers=a_hdr,
            json={
                "weight_fairness": 0.35,
                "split_penalty_k": 45.0,
                "reason": "Increase fairness priority for evening rush",
            },
        )
        assert upd_resp.status_code == 200
        updated_cfg = upd_resp.json()
        assert updated_cfg["weight_fairness"] == 0.35
        assert updated_cfg["split_penalty_k"] == 45.0

        ws_msg = ws.receive_json()
        assert ws_msg["event"] == "engine_config.updated"
        assert ws_msg["status"] == "updated"
        assert "weight_fairness" not in ws_msg
        assert "split_penalty_k" not in ws_msg

    # List users and prevent self-suspension
    users_resp = client.get("/api/v1/admin/users", headers=a_hdr)
    assert users_resp.status_code == 200
    users = users_resp.json()
    assert len(users) == 3

    admin_id = admin_login["user"]["id"]
    taker_id = taker["user"]["id"]

    self_suspend = client.patch(
        f"/api/v1/admin/users/{admin_id}/toggle-active",
        headers=a_hdr,
        json={"reason": "Self suspend attempt"},
    )
    assert self_suspend.status_code == 400

    missing_user = client.patch(
        "/api/v1/admin/users/99999/toggle-active",
        headers=a_hdr,
        json={"reason": "Missing"},
    )
    assert missing_user.status_code == 404

    # Suspend taker -> taker immediately blocked from portal routes
    suspend_resp = client.patch(
        f"/api/v1/admin/users/{taker_id}/toggle-active",
        headers=a_hdr,
        json={"reason": "Repeated no-shows"},
    )
    assert suspend_resp.status_code == 200
    assert suspend_resp.json()["is_active"] is False
    assert client.get("/api/v1/taker/feed", headers=t_hdr).status_code == 403

    # Reactivate taker -> access restored
    reactivate_resp = client.patch(
        f"/api/v1/admin/users/{taker_id}/toggle-active",
        headers=a_hdr,
        json={"reason": "Appeal approved"},
    )
    assert reactivate_resp.status_code == 200
    assert reactivate_resp.json()["is_active"] is True
    assert client.get("/api/v1/taker/feed", headers=t_hdr).status_code == 200

    # Audit logs record engine_config.updated and user.active_toggled entries
    logs_resp = client.get("/api/v1/admin/audit-logs?limit=10", headers=a_hdr)
    assert logs_resp.status_code == 200
    actions = [entry["action"] for entry in logs_resp.json()]
    assert "engine_config.updated" in actions
    assert "user.active_toggled" in actions
