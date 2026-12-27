"""Admin Control Center API tests: RBAC, live overview KPIs, config, and overrides."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import FoodBatch, User, UserRole
from security import hash_password
from service.allocator import allocate_batch_requests
from service.scheduler import run_scheduler_tick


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
    assert live["kpis"]["total_meals_listed"] == 40
    assert live["kpis"]["utilization_pct"] == 100.0
    assert live["kpis"]["pending_requests"] == 0
    assert live["kpis"]["awaiting_confirmation"] == 0
    assert live["kpis"]["fairness_disparity_g"] == 0.0
    assert live["kpis"]["reported_issues_count"] == 1

    # Admin has full visibility into engine config, solver score breakdown, and OTP
    assert "weight_urgency" in live["engine_config"]
    assert "split_penalty_k" in live["engine_config"]

    assert len(live["batches"]) == 1
    batch_detail = live["batches"][0]
    assert batch_detail["latitude"] == 12.972
    assert batch_detail["longitude"] == 77.608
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

    # Reject handover_buffer_minutes = 0 to match PostgreSQL CHECK (> 0) -> 422
    bad_buffer = client.put(
        "/api/v1/admin/engine-config",
        headers=a_hdr,
        json={"handover_buffer_minutes": 0},
    )
    assert bad_buffer.status_code == 422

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


def test_admin_toggle_pause_force_allocate_and_manual_assign(
    client: TestClient, db_session: Session
) -> None:
    admin_login, prov, taker = _setup_admin_provider_taker(client, db_session)
    a_hdr = {"Authorization": f"Bearer {admin_login['access_token']}"}
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t_hdr = {"Authorization": f"Bearer {taker['access_token']}"}
    taker_profile_id = taker["user"]["taker_profile"]["id"]
    taker_user_id = taker["user"]["id"]

    now = utcnow()
    # Batch 1: test pause toggle preventing scheduler auto-allocation, then force-allocate
    b1 = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Curd Rice Trays",
            "dietary_type": "veg",
            "total_quantity": 30,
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
            f"/api/v1/taker/batches/{b1['id']}/request",
            headers=t_hdr,
            json={"requested_meals": 30, "urgency_level": "immediate", "needed_within_hours": 1.0},
        ).status_code
        == 201
    )

    # Pause auto-allocation -> scheduler skips batch even after window expires
    paused = client.post(
        f"/api/v1/admin/batches/{b1['id']}/toggle-pause",
        headers=a_hdr,
        json={"reason": "Hold for manual review"},
    )
    assert paused.status_code == 200
    assert paused.json()["auto_allocate_paused"] is True

    b1_row = db_session.get(FoodBatch, b1["id"])
    assert b1_row is not None
    b1_row.request_window_ends_at = now - timedelta(seconds=5)
    db_session.commit()
    assert run_scheduler_tick(db_session, now=now)["batches_processed"] == 0

    # Force-allocate runs optimizer immediately
    forced = client.post(
        f"/api/v1/admin/batches/{b1['id']}/force-allocate",
        headers=a_hdr,
        json={"reason": "Release immediately"},
    )
    assert forced.status_code == 200
    forced_data = forced.json()
    assert forced_data["status"] == "allocated"
    assert forced_data["remaining_quantity"] == 0
    assert len(forced_data["allocations"]) == 1
    assert forced_data["allocations"][0]["priority_score"] is not None

    # Batch 2: test manual-assign guards (over-allocation, inactive taker, missing batch) and success
    b2 = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Emergency Meal Packs",
            "dietary_type": "veg",
            "total_quantity": 25,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "Brigade Road",
            "latitude": 12.972,
            "longitude": 77.608,
            "safety_confirmed": True,
        },
    ).json()

    # Missing batch -> 404
    assert (
        client.post(
            "/api/v1/admin/batches/99999/manual-assign",
            headers=a_hdr,
            json={"taker_id": taker_profile_id, "allocated_meals": 10},
        ).status_code
        == 404
    )

    # Over-allocation -> 400
    over_resp = client.post(
        f"/api/v1/admin/batches/{b2['id']}/manual-assign",
        headers=a_hdr,
        json={"taker_id": taker_profile_id, "allocated_meals": 26, "reason": "Too large"},
    )
    assert over_resp.status_code == 400
    assert "exceeds remaining quantity" in over_resp.json()["detail"]

    # Suspend taker -> manual-assign rejected (400)
    assert (
        client.patch(
            f"/api/v1/admin/users/{taker_user_id}/toggle-active",
            headers=a_hdr,
            json={"reason": "Temp suspend"},
        ).status_code
        == 200
    )
    inactive_resp = client.post(
        f"/api/v1/admin/batches/{b2['id']}/manual-assign",
        headers=a_hdr,
        json={"taker_id": taker_profile_id, "allocated_meals": 15, "reason": "Try suspended"},
    )
    assert inactive_resp.status_code == 400
    assert "inactive" in inactive_resp.json()["detail"].lower()

    # Reactivate taker -> manual-assign succeeds (201)
    assert (
        client.patch(
            f"/api/v1/admin/users/{taker_user_id}/toggle-active",
            headers=a_hdr,
            json={"reason": "Reactivate"},
        ).status_code
        == 200
    )
    assigned = client.post(
        f"/api/v1/admin/batches/{b2['id']}/manual-assign",
        headers=a_hdr,
        json={"taker_id": taker_profile_id, "allocated_meals": 15, "reason": "Priority rescue"},
    )
    assert assigned.status_code == 201, assigned.text
    alloc_data = assigned.json()
    assert alloc_data["is_manual_override"] is True
    assert alloc_data["allocated_meals"] == 15
    assert alloc_data["status"] == "awaiting_confirmation"
    assert len(alloc_data["pickup_code"]) == 4

    # Remaining quantity is now 10 -> requesting 11 fails over-allocation guard
    second_over = client.post(
        f"/api/v1/admin/batches/{b2['id']}/manual-assign",
        headers=a_hdr,
        json={"taker_id": taker_profile_id, "allocated_meals": 11, "reason": "Exceeds 10 left"},
    )
    assert second_over.status_code == 400

    # Both taker and provider received notifications + audit entries exist
    taker_notifs = client.get("/api/v1/taker/notifications", headers=t_hdr).json()
    prov_notifs = client.get("/api/v1/provider/notifications", headers=p_hdr).json()
    assert any(n["type"] == "allocation_assigned" for n in taker_notifs)
    assert any(n["type"] == "batch_allocated" for n in prov_notifs)

    audit_actions = {
        row["action"] for row in client.get("/api/v1/admin/audit-logs", headers=a_hdr).json()
    }
    assert "batch.pause_toggled" in audit_actions
    assert "allocation.manual_assign" in audit_actions


def test_admin_override_reassignment_and_cancel_allocation(
    client: TestClient, db_session: Session
) -> None:
    admin_login, prov, taker1 = _setup_admin_provider_taker(client, db_session)
    taker2 = client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin_test_taker2@example.com",
            "password": "Password123!",
            "full_name": "Shelter Coordinator",
            "role": "taker",
            "organization_name": "Starlight Shelter",
            "taker_type": "shelter",
            "latitude": 12.979,
            "longitude": 77.614,
            "service_radius_km": 15.0,
            "max_capacity_meals": 80,
            "accepts_veg": True,
            "accepts_non_veg": True,
        },
    ).json()

    a_hdr = {"Authorization": f"Bearer {admin_login['access_token']}"}
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t1_hdr = {"Authorization": f"Bearer {taker1['access_token']}"}
    t2_hdr = {"Authorization": f"Bearer {taker2['access_token']}"}

    t1_pid = taker1["user"]["taker_profile"]["id"]
    t2_pid = taker2["user"]["taker_profile"]["id"]

    now = utcnow()
    batch = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Override Test Batch",
            "dietary_type": "veg",
            "total_quantity": 30,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "Brigade Road",
            "latitude": 12.972,
            "longitude": 77.608,
            "safety_confirmed": True,
        },
    ).json()

    # Manual-assign 20 meals to taker1, then taker1 confirms
    assigned = client.post(
        f"/api/v1/admin/batches/{batch['id']}/manual-assign",
        headers=a_hdr,
        json={"taker_id": t1_pid, "allocated_meals": 20, "reason": "Initial assign"},
    ).json()
    alloc_id = assigned["id"]

    confirmed = client.post(
        f"/api/v1/taker/allocations/{alloc_id}/confirm", headers=t1_hdr
    ).json()
    assert confirmed["status"] == "confirmed"

    # Over-allocation override (> 30 total) rejected -> 400
    over_override = client.patch(
        f"/api/v1/admin/allocations/{alloc_id}/override",
        headers=a_hdr,
        json={"allocated_meals": 35, "reason": "Too many"},
    )
    assert over_override.status_code == 400

    # Reassign to taker2 with 25 meals -> status resets to awaiting_confirmation, both notified
    reassigned = client.patch(
        f"/api/v1/admin/allocations/{alloc_id}/override",
        headers=a_hdr,
        json={"taker_id": t2_pid, "allocated_meals": 25, "reason": "Closer van"},
    )
    assert reassigned.status_code == 200, reassigned.text
    r_data = reassigned.json()
    assert r_data["taker_id"] == t2_pid
    assert r_data["allocated_meals"] == 25
    assert r_data["status"] == "awaiting_confirmation"
    assert r_data["confirmed_at"] is None
    assert r_data["is_manual_override"] is True

    t1_notifs = client.get("/api/v1/taker/notifications", headers=t1_hdr).json()
    t2_notifs = client.get("/api/v1/taker/notifications", headers=t2_hdr).json()
    assert any(n["type"] == "allocation_reassigned" for n in t1_notifs)
    assert any(n["type"] == "allocation_assigned" for n in t2_notifs)

    # Cancel allocation -> releases meals penalty-free and notifies taker2
    cancelled = client.post(
        f"/api/v1/admin/allocations/{alloc_id}/cancel",
        headers=a_hdr,
        json={"reason": "Kitchen closed early"},
    )
    assert cancelled.status_code == 200
    c_data = cancelled.json()
    assert c_data["status"] == "cancelled"
    assert c_data["avoidable_taker_failure"] is False

    # Re-cancelling terminal allocation -> 400
    assert (
        client.post(
            f"/api/v1/admin/allocations/{alloc_id}/cancel",
            headers=a_hdr,
            json={"reason": "Second cancel"},
        ).status_code
        == 400
    )

    t2_notifs_after = client.get("/api/v1/taker/notifications", headers=t2_hdr).json()
    assert any(n["type"] == "allocation_cancelled" for n in t2_notifs_after)

    batch_row = db_session.get(FoodBatch, batch["id"])
    assert batch_row is not None
    db_session.refresh(batch_row)
    assert batch_row.remaining_quantity == 30

    audit_actions = {
        row["action"] for row in client.get("/api/v1/admin/audit-logs", headers=a_hdr).json()
    }
    assert "allocation.override" in audit_actions
    assert "allocation.cancelled" in audit_actions
