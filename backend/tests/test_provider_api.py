"""Provider Portal API tests: batch publishing, privacy boundaries, and notifications."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import AllocationStatus, BatchRequest, UrgencyLevel
from repo import allocation_repo, batch_repo, engine_repo, user_repo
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


def test_provider_handover_otp_verification_and_lockout(
    client: TestClient, db_session: Session
) -> None:
    prov, taker = _register_provider_and_taker(client)
    other_prov = client.post(
        "/api/v1/auth/register",
        json={
            "email": "other_prov@example.com",
            "password": "Password123!",
            "full_name": "Other Chef",
            "role": "provider",
            "organization_name": "Other Bistro",
            "latitude": 12.975,
            "longitude": 77.605,
        },
    ).json()

    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    other_hdr = {"Authorization": f"Bearer {other_prov['access_token']}"}
    now = utcnow()

    batch_id = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Handover Batch",
            "dietary_type": "veg",
            "total_quantity": 30,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "Church Street",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()["id"]

    batch_repo.create_batch_request(
        db_session,
        BatchRequest(
            batch_id=batch_id,
            taker_id=taker["user"]["taker_profile"]["id"],
            requested_meals=30,
            urgency_level=UrgencyLevel.immediate,
            needed_by=now + timedelta(hours=1),
        ),
    )
    db_session.commit()
    alloc = allocate_batch_requests(db_session, batch_id, now=now)[0]

    # Unconfirmed allocation cannot be handed over
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc.id}/handover",
            headers=p_hdr,
            json={"pickup_code": alloc.pickup_code, "collected_meals": 30},
        ).status_code
        == 400
    )

    alloc.status = AllocationStatus.confirmed
    alloc.confirmed_at = now
    db_session.commit()

    # Non-owner provider gets 403
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc.id}/handover",
            headers=other_hdr,
            json={"pickup_code": alloc.pickup_code, "collected_meals": 30},
        ).status_code
        == 403
    )

    # collected_meals > allocated_meals -> 400
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc.id}/handover",
            headers=p_hdr,
            json={"pickup_code": alloc.pickup_code, "collected_meals": 35},
        ).status_code
        == 400
    )

    # Valid OTP handover completes batch & updates stats
    ok = client.post(
        f"/api/v1/provider/allocations/{alloc.id}/handover",
        headers=p_hdr,
        json={"pickup_code": alloc.pickup_code, "collected_meals": 30, "distributed_meals": 28},
    )
    assert ok.status_code == 200
    assert ok.json()["allocation_status"] == "collected"
    assert ok.json()["batch_status"] == "completed"
    prov_profile = user_repo.get_provider_by_user_id(db_session, prov["user"]["id"])
    assert prov_profile is not None and prov_profile.completed_donations == 1
    assert prov_profile.total_meals_donated == 30

    # Second batch to test 5-attempt OTP brute-force lockout (400 x 4 -> 429)
    batch2_id = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Lockout Batch",
            "dietary_type": "veg",
            "total_quantity": 20,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "Church Street",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()["id"]
    batch_repo.create_batch_request(
        db_session,
        BatchRequest(
            batch_id=batch2_id,
            taker_id=taker["user"]["taker_profile"]["id"],
            requested_meals=20,
            urgency_level=UrgencyLevel.immediate,
            needed_by=now + timedelta(hours=1),
        ),
    )
    db_session.commit()
    alloc2 = allocate_batch_requests(db_session, batch2_id, now=now)[0]
    alloc2.status = AllocationStatus.confirmed
    db_session.commit()

    wrong_otp = "0000" if alloc2.pickup_code != "0000" else "9999"
    for _ in range(4):
        assert (
            client.post(
                f"/api/v1/provider/allocations/{alloc2.id}/handover",
                headers=p_hdr,
                json={"pickup_code": wrong_otp, "collected_meals": 20},
            ).status_code
            == 400
        )

    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc2.id}/handover",
            headers=p_hdr,
            json={"pickup_code": wrong_otp, "collected_meals": 20},
        ).status_code
        == 429
    )
    # Locked even if real OTP is supplied afterwards
    assert (
        client.post(
            f"/api/v1/provider/allocations/{alloc2.id}/handover",
            headers=p_hdr,
            json={"pickup_code": alloc2.pickup_code, "collected_meals": 20},
        ).status_code
        == 429
    )
    assert "allocation.otp_locked" in {
        row.action for row in engine_repo.list_audit_logs(db_session)
    }
    assert allocation_repo.get_allocation_by_id(db_session, alloc2.id).otp_failed_attempts == 5


def test_provider_no_show_rollover_and_pickup_feedback(
    client: TestClient, db_session: Session
) -> None:
    prov, taker1 = _register_provider_and_taker(client)
    taker2 = client.post(
        "/api/v1/auth/register",
        json={
            "email": "taker2_api@example.com",
            "password": "Password123!",
            "full_name": "Taker Two",
            "role": "taker",
            "organization_name": "Moonlight Shelter",
            "taker_type": "shelter",
            "latitude": 12.981,
            "longitude": 77.615,
            "service_radius_km": 15.0,
            "max_capacity_meals": 80,
        },
    ).json()

    cfg = engine_repo.get_or_create_engine_config(db_session)
    cfg.split_penalty_k = 100.0
    db_session.commit()

    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    now = utcnow()
    batch_id = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "NoShow Batch",
            "dietary_type": "veg",
            "total_quantity": 40,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=2)).isoformat(),
            "pickup_address": "Church Street",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()["id"]

    t1_id = taker1["user"]["taker_profile"]["id"]
    t2_id = taker2["user"]["taker_profile"]["id"]
    batch_repo.create_batch_request(
        db_session,
        BatchRequest(
            batch_id=batch_id,
            taker_id=t1_id,
            requested_meals=40,
            urgency_level=UrgencyLevel.immediate,
            needed_by=now + timedelta(minutes=30),
        ),
    )
    batch_repo.create_batch_request(
        db_session,
        BatchRequest(
            batch_id=batch_id,
            taker_id=t2_id,
            requested_meals=40,
            urgency_level=UrgencyLevel.soon,
            needed_by=now + timedelta(hours=1),
        ),
    )
    db_session.commit()

    first_alloc = allocate_batch_requests(db_session, batch_id, now=now)[0]
    assert first_alloc.taker_id == t1_id

    # Feedback before handover or no-show -> 400
    assert (
        client.post(
            f"/api/v1/provider/allocations/{first_alloc.id}/feedback",
            headers=p_hdr,
            json={"punctuality_rating": 5, "communication_rating": 5, "quantity_matched": True},
        ).status_code
        == 400
    )

    # Mark no-show -> rolls over to taker2 and lowers taker1 reliability
    noshow_resp = client.post(
        f"/api/v1/provider/allocations/{first_alloc.id}/no-show",
        headers=p_hdr,
        json={"reason": "Did not arrive", "avoidable_taker_failure": True},
    )
    assert noshow_resp.status_code == 200
    assert noshow_resp.json()["allocation_status"] == "no_show"
    assert noshow_resp.json()["remaining_quantity"] == 0

    active = allocation_repo.list_allocations_for_batch(db_session, batch_id, active_only=True)
    assert len(active) == 1 and active[0].taker_id == t2_id

    # Provider submits feedback on no-show allocation; duplicate returns 409
    fb_resp = client.post(
        f"/api/v1/provider/allocations/{first_alloc.id}/feedback",
        headers=p_hdr,
        json={
            "punctuality_rating": 1,
            "communication_rating": 2,
            "quantity_matched": False,
            "comment": "No communication",
            "issue_reported": True,
        },
    )
    assert fb_resp.status_code == 201 and fb_resp.json()["issue_reported"] is True
    assert (
        client.post(
            f"/api/v1/provider/allocations/{first_alloc.id}/feedback",
            headers=p_hdr,
            json={"punctuality_rating": 3, "communication_rating": 3},
        ).status_code
        == 409
    )
    t1_profile = user_repo.get_taker_by_id(db_session, t1_id)
    assert t1_profile is not None and t1_profile.reliability_score < 75.0
