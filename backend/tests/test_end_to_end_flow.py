"""End-to-End API flow tests covering the full FAIR-FOOD multi-portal lifecycle."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import AllocationStatus, BatchStatus
from repo import allocation_repo, batch_repo, user_repo
from seed import seed_database
from service.scheduler import run_scheduler_tick
from tests.conftest import FORBIDDEN_ENGINE_KEYS, collect_keys


def _login(client: TestClient, email: str, password: str, expected_role: str) -> dict:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password, "expected_role": expected_role},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_full_end_to_end_lifecycle_window_confirm_otp_feedback_and_audit(
    client: TestClient, db_session: Session
) -> None:
    seed_database(db_session)

    # Wrong-role login blocked with 403
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "email": "hotel@fairfood.org",
                "password": "Provider123!",
                "expected_role": "admin",
            },
        ).status_code
        == 403
    )

    admin = _login(client, "admin@fairfood.org", "AdminPass123!", "admin")
    prov = _login(client, "hotel@fairfood.org", "Provider123!", "provider")
    taker1 = _login(client, "hope@fairfood.org", "Taker123!", "taker")
    taker2 = _login(client, "shelter@fairfood.org", "Taker123!", "taker")

    a_hdr = {"Authorization": f"Bearer {admin['access_token']}"}
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t1_hdr = {"Authorization": f"Bearer {taker1['access_token']}"}
    t2_hdr = {"Authorization": f"Bearer {taker2['access_token']}"}

    # Admin updates engine_config live
    cfg_resp = client.put(
        "/api/v1/admin/engine-config",
        headers=a_hdr,
        json={
            "weight_urgency": 0.30,
            "split_penalty_k": 80.0,
            "reason": "Prioritize single immediate recipient for E2E test",
        },
    )
    assert cfg_resp.status_code == 200 and cfg_resp.json()["split_penalty_k"] == 80.0

    # Provider uploads batch
    now = utcnow()
    batch_resp = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Evening Veg Dinner Surplus",
            "category": "cooked_meals",
            "dietary_type": "veg",
            "total_quantity": 50,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "12 MG Road, Bengaluru",
            "latitude": 12.9756,
            "longitude": 77.6066,
            "safety_confirmed": True,
        },
    )
    assert batch_resp.status_code == 201
    batch_id = batch_resp.json()["id"]
    assert collect_keys(batch_resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Two takers raise requests
    assert (
        client.post(
            f"/api/v1/taker/batches/{batch_id}/request",
            headers=t1_hdr,
            json={"requested_meals": 50, "urgency_level": "immediate", "needed_within_hours": 0.5},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/taker/batches/{batch_id}/request",
            headers=t2_hdr,
            json={"requested_meals": 50, "urgency_level": "flexible", "needed_within_hours": 4.0},
        ).status_code
        == 201
    )

    p_batches = client.get("/api/v1/provider/batches", headers=p_hdr).json()
    target_b = next(b for b in p_batches if b["id"] == batch_id)
    assert target_b["request_count"] == 2 and target_b["assigned_allocations"] == []
    assert collect_keys(p_batches).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Simulate 10-min request window closing -> silent OR-Tools CP-SAT allocation
    batch_obj = batch_repo.get_batch_by_id(db_session, batch_id)
    assert batch_obj is not None
    batch_obj.request_window_ends_at = now - timedelta(seconds=1)
    db_session.commit()
    assert run_scheduler_tick(db_session, now=now)["batches_processed"] >= 1

    t1_act = client.get("/api/v1/taker/my-activity", headers=t1_hdr).json()
    assert collect_keys(t1_act).isdisjoint(FORBIDDEN_ENGINE_KEYS)
    allocs = [a for a in t1_act["allocations"] if a["batch_id"] == batch_id]
    assert len(allocs) == 1 and allocs[0]["pickup_code"] is None
    alloc_id = allocs[0]["id"]

    # Confirm within 5-min TTL -> OTP revealed
    confirm_resp = client.post(f"/api/v1/taker/allocations/{alloc_id}/confirm", headers=t1_hdr)
    assert confirm_resp.status_code == 200
    otp = confirm_resp.json()["pickup_code"]
    assert otp is not None and len(otp) == 4

    # Wrong OTP fails (400), right OTP succeeds (200)
    wrong_otp = "0000" if otp != "0000" else "9999"
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc_id}/handover",
            headers=p_hdr,
            json={"pickup_code": wrong_otp, "collected_meals": 50, "distributed_meals": 50},
        ).status_code
        == 400
    )
    ok_handover = client.post(
        f"/api/v1/provider/allocations/{alloc_id}/handover",
        headers=p_hdr,
        json={"pickup_code": otp, "collected_meals": 50, "distributed_meals": 48},
    )
    assert ok_handover.status_code == 200
    assert ok_handover.json()["batch_status"] == "completed"

    # Mutual ratings update Bayesian quality & reliability scores
    assert (
        client.post(
            f"/api/v1/taker/allocations/{alloc_id}/feedback",
            headers=t1_hdr,
            json={
                "freshness_rating": 5,
                "quality_rating": 5,
                "packaging_rating": 5,
                "accuracy_rating": 5,
                "comment": "Warm and neatly packed",
                "issue_reported": False,
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc_id}/feedback",
            headers=p_hdr,
            json={
                "punctuality_rating": 5,
                "communication_rating": 5,
                "quantity_matched": True,
                "comment": "Arrived right on time",
                "issue_reported": False,
            },
        ).status_code
        == 201
    )

    live = client.get("/api/v1/admin/live", headers=a_hdr).json()
    hotel_summary = next(p for p in live["providers"] if p["email"] == "hotel@fairfood.org")
    hope_summary = next(t for t in live["takers"] if t["email"] == "hope@fairfood.org")
    assert hotel_summary["quality_score"] > 75.0
    assert hope_summary["reliability_score"] > 75.0

    audit_actions = {
        row["action"] for row in client.get("/api/v1/admin/audit-logs", headers=a_hdr).json()
    }
    for expected in (
        "engine_config.updated",
        "batch.created",
        "request.created",
        "batch.allocated",
        "allocation.confirmed",
        "allocation.collected",
        "feedback.taker_submitted",
        "feedback.provider_submitted",
    ):
        assert expected in audit_actions


def test_decline_expiry_and_noshow_rollovers(client: TestClient, db_session: Session) -> None:
    seed_database(db_session)
    admin = _login(client, "admin@fairfood.org", "AdminPass123!", "admin")
    prov = _login(client, "hotel@fairfood.org", "Provider123!", "provider")
    t1 = _login(client, "hope@fairfood.org", "Taker123!", "taker")
    t2 = _login(client, "shelter@fairfood.org", "Taker123!", "taker")
    t3 = _login(client, "care@fairfood.org", "Taker123!", "taker")

    a_hdr = {"Authorization": f"Bearer {admin['access_token']}"}
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t1_hdr = {"Authorization": f"Bearer {t1['access_token']}"}
    t2_hdr = {"Authorization": f"Bearer {t2['access_token']}"}
    t3_hdr = {"Authorization": f"Bearer {t3['access_token']}"}

    client.put("/api/v1/admin/engine-config", headers=a_hdr, json={"split_penalty_k": 100.0})

    now = utcnow()
    batch_id = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Rollover Chain Veg Batch",
            "dietary_type": "veg",
            "total_quantity": 40,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "12 MG Road",
            "latitude": 12.9756,
            "longitude": 77.6066,
            "safety_confirmed": True,
        },
    ).json()["id"]

    client.post(
        f"/api/v1/taker/batches/{batch_id}/request",
        headers=t1_hdr,
        json={"requested_meals": 40, "urgency_level": "immediate", "needed_within_hours": 0.5},
    )
    client.post(
        f"/api/v1/taker/batches/{batch_id}/request",
        headers=t2_hdr,
        json={"requested_meals": 40, "urgency_level": "soon", "needed_within_hours": 1.5},
    )
    client.post(
        f"/api/v1/taker/batches/{batch_id}/request",
        headers=t3_hdr,
        json={"requested_meals": 40, "urgency_level": "flexible", "needed_within_hours": 4.0},
    )

    alloc_batch = client.post(
        f"/api/v1/admin/batches/{batch_id}/force-allocate", headers=a_hdr
    ).json()
    first_alloc = alloc_batch["allocations"][0]
    headers_by_tid = {
        t1["user"]["taker_profile"]["id"]: t1_hdr,
        t2["user"]["taker_profile"]["id"]: t2_hdr,
        t3["user"]["taker_profile"]["id"]: t3_hdr,
    }

    # Winner 1 declines -> rolls over to Winner 2
    assert (
        client.post(
            f"/api/v1/taker/allocations/{first_alloc['id']}/decline",
            headers=headers_by_tid[first_alloc["taker_id"]],
            json={"reason": "Vehicle unavailable"},
        ).status_code
        == 200
    )
    second = [
        a
        for a in allocation_repo.list_allocations_for_batch(db_session, batch_id, active_only=True)
        if a.status == AllocationStatus.awaiting_confirmation
    ][0]
    assert second.taker_id != first_alloc["taker_id"]

    # Winner 2 misses 5-min TTL -> scheduler expires and rolls over to Winner 3
    second.confirm_expires_at = utcnow() - timedelta(seconds=10)
    db_session.commit()
    assert run_scheduler_tick(db_session)["allocations_expired"] >= 1

    third = [
        a
        for a in allocation_repo.list_allocations_for_batch(db_session, batch_id, active_only=True)
        if a.status == AllocationStatus.awaiting_confirmation
    ][0]
    assert third.taker_id not in (first_alloc["taker_id"], second.taker_id)

    # Winner 3 confirms, then provider marks no-show -> batch becomes unallocated with 40 remaining
    assert (
        client.post(
            f"/api/v1/taker/allocations/{third.id}/confirm", headers=headers_by_tid[third.taker_id]
        ).status_code
        == 200
    )
    noshow = client.post(
        f"/api/v1/provider/allocations/{third.id}/no-show",
        headers=p_hdr,
        json={"reason": "Did not arrive", "avoidable_taker_failure": True},
    )
    assert noshow.status_code == 200
    assert noshow.json()["remaining_quantity"] == 40
    assert noshow.json()["batch_status"] == "unallocated"


def test_admin_controls_and_audit_trail(client: TestClient, db_session: Session) -> None:
    seed_database(db_session)
    admin = _login(client, "admin@fairfood.org", "AdminPass123!", "admin")
    prov = _login(client, "hotel@fairfood.org", "Provider123!", "provider")
    t1 = _login(client, "hope@fairfood.org", "Taker123!", "taker")
    t2 = _login(client, "shelter@fairfood.org", "Taker123!", "taker")

    a_hdr = {"Authorization": f"Bearer {admin['access_token']}"}
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    t1_hdr = {"Authorization": f"Bearer {t1['access_token']}"}

    t1_pid = t1["user"]["taker_profile"]["id"]
    t2_pid = t2["user"]["taker_profile"]["id"]
    t2_uid = t2["user"]["id"]

    now = utcnow()
    batch_id = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Admin Controls Batch",
            "dietary_type": "veg",
            "total_quantity": 60,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "12 MG Road",
            "latitude": 12.9756,
            "longitude": 77.6066,
            "safety_confirmed": True,
        },
    ).json()["id"]

    client.post(
        f"/api/v1/taker/batches/{batch_id}/request",
        headers=t1_hdr,
        json={"requested_meals": 30, "urgency_level": "immediate", "needed_within_hours": 1.0},
    )

    # Pause prevents auto-allocation
    assert (
        client.post(
            f"/api/v1/admin/batches/{batch_id}/toggle-pause",
            headers=a_hdr,
            json={"reason": "Hold"},
        ).json()["auto_allocate_paused"]
        is True
    )
    batch_obj = batch_repo.get_batch_by_id(db_session, batch_id)
    assert batch_obj is not None
    batch_obj.request_window_ends_at = now - timedelta(seconds=10)
    db_session.commit()
    run_scheduler_tick(db_session, now=now)
    db_session.refresh(batch_obj)
    assert batch_obj.status == BatchStatus.open

    # Force-allocate -> 30 allocated, 30 remaining
    forced = client.post(
        f"/api/v1/admin/batches/{batch_id}/force-allocate", headers=a_hdr
    ).json()
    assert forced["remaining_quantity"] == 30 and forced["status"] == "partially_allocated"

    # Manual-assign 25 to T2
    manual = client.post(
        f"/api/v1/admin/batches/{batch_id}/manual-assign",
        headers=a_hdr,
        json={"taker_id": t2_pid, "allocated_meals": 25, "reason": "Direct"},
    ).json()
    assert manual["is_manual_override"] is True

    # Override to 30 & reassign to T1
    overridden = client.patch(
        f"/api/v1/admin/allocations/{manual['id']}/override",
        headers=a_hdr,
        json={"taker_id": t1_pid, "allocated_meals": 30, "reason": "Reassign"},
    ).json()
    assert overridden["allocated_meals"] == 30 and overridden["taker_id"] == t1_pid

    # Cancel -> releases 30 meals without penalizing T1 reliability
    t1_obj = user_repo.get_taker_by_id(db_session, t1_pid)
    assert t1_obj is not None
    rel_before = t1_obj.reliability_score
    cancelled = client.post(
        f"/api/v1/admin/allocations/{manual['id']}/cancel",
        headers=a_hdr,
        json={"reason": "External cancel"},
    ).json()
    assert cancelled["status"] == "cancelled" and cancelled["avoidable_taker_failure"] is False
    db_session.refresh(t1_obj)
    assert t1_obj.reliability_score == rel_before

    # Toggle user active
    assert len(client.get("/api/v1/admin/users", headers=a_hdr).json()) >= 6
    assert (
        client.patch(
            f"/api/v1/admin/users/{t2_uid}/toggle-active", headers=a_hdr
        ).json()["is_active"]
        is False
    )
    assert (
        client.patch(
            f"/api/v1/admin/users/{t2_uid}/toggle-active", headers=a_hdr
        ).json()["is_active"]
        is True
    )
