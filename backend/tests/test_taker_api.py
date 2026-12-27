"""Taker Portal API tests: eligibility-filtered feed, requests, confirmation, and feedback."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from database import utcnow
from models import Allocation, FoodBatch, ProviderProfile, TakerProfile
from repo import user_repo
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


def test_taker_confirm_otp_reveal_expired_ttl_decline_and_feedback(
    client: TestClient, db_session: Session
) -> None:
    prov, veg_taker, all_taker = _register_taker_fixtures(client)
    p_hdr = {"Authorization": f"Bearer {prov['access_token']}"}
    veg_hdr = {"Authorization": f"Bearer {veg_taker['access_token']}"}
    all_hdr = {"Authorization": f"Bearer {all_taker['access_token']}"}

    now = utcnow()
    # Batch 1: test voluntary decline rollover (penalty-free) + confirm + handover + feedback
    b1 = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Dal Khichdi Trays",
            "dietary_type": "veg",
            "total_quantity": 18,
            "prepared_at": (now - timedelta(minutes=10)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()

    # Both takers request full batch; since min_pickup=10, 18 meals cannot split -> single winner
    assert (
        client.post(
            f"/api/v1/taker/batches/{b1['id']}/request",
            headers=veg_hdr,
            json={"requested_meals": 18, "urgency_level": "immediate", "needed_within_hours": 1.0},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/taker/batches/{b1['id']}/request",
            headers=all_hdr,
            json={"requested_meals": 18, "urgency_level": "flexible", "needed_within_hours": 2.5},
        ).status_code
        == 201
    )

    veg_profile = user_repo.get_taker_by_user_id(db_session, veg_taker["user"]["id"])
    prov_profile = user_repo.get_provider_by_user_id(db_session, prov["user"]["id"])
    assert veg_profile is not None and prov_profile is not None
    veg_profile_id = veg_profile.id
    prov_profile_id = prov_profile.id

    allocs = allocate_batch_requests(db_session, b1["id"], commit=True)
    assert len(allocs) == 1
    first_alloc_id = allocs[0].id
    first_winner_is_veg = allocs[0].taker_id == veg_profile_id
    winner_hdr = veg_hdr if first_winner_is_veg else all_hdr
    other_hdr = all_hdr if first_winner_is_veg else veg_hdr
    winner_taker_id = allocs[0].taker_id

    # Non-owner cannot confirm or decline -> 403
    assert (
        client.post(f"/api/v1/taker/allocations/{first_alloc_id}/confirm", headers=other_hdr).status_code
        == 403
    )
    assert (
        client.post(f"/api/v1/taker/allocations/{first_alloc_id}/decline", headers=other_hdr).status_code
        == 403
    )

    # Winner voluntarily declines -> penalty-free reliability, rolls over to other taker
    winner_profile_before = db_session.get(TakerProfile, winner_taker_id)
    assert winner_profile_before is not None
    reliability_before = winner_profile_before.reliability_score

    decline_resp = client.post(
        f"/api/v1/taker/allocations/{first_alloc_id}/decline",
        headers=winner_hdr,
        json={"reason": "Vehicle unavailable"},
    )
    assert decline_resp.status_code == 200
    assert decline_resp.json()["status"] == "declined"
    assert decline_resp.json()["pickup_code"] is None
    assert collect_keys(decline_resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    db_session.expire_all()
    winner_profile_after = db_session.get(TakerProfile, winner_taker_id)
    assert winner_profile_after is not None
    assert winner_profile_after.reliability_score == reliability_before

    # Second taker received the rolled-over allocation (OTP still hidden pre-confirm)
    other_activity = client.get("/api/v1/taker/my-activity", headers=other_hdr).json()
    assert len(other_activity["allocations"]) == 1
    rolled_alloc = other_activity["allocations"][0]
    assert rolled_alloc["status"] == "awaiting_confirmation"
    assert rolled_alloc["pickup_code"] is None

    # Feedback before pickup -> 400
    early_fb = client.post(
        f"/api/v1/taker/allocations/{rolled_alloc['id']}/feedback",
        headers=other_hdr,
        json={
            "freshness_rating": 5,
            "quality_rating": 5,
            "packaging_rating": 5,
            "accuracy_rating": 5,
        },
    )
    assert early_fb.status_code == 400

    # Second taker confirms -> OTP revealed & provider notified
    confirm_resp = client.post(
        f"/api/v1/taker/allocations/{rolled_alloc['id']}/confirm", headers=other_hdr
    )
    assert confirm_resp.status_code == 200
    confirmed = confirm_resp.json()
    assert confirmed["status"] == "confirmed"
    otp = confirmed["pickup_code"]
    assert otp is not None and len(otp) == 4 and otp.isdigit()
    assert collect_keys(confirmed).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Provider sees confirmation notification
    prov_notifs = client.get("/api/v1/provider/notifications", headers=p_hdr).json()
    assert any(n["type"] == "allocation_confirmed" for n in prov_notifs)

    # Re-confirming already confirmed allocation -> 400
    assert (
        client.post(f"/api/v1/taker/allocations/{rolled_alloc['id']}/confirm", headers=other_hdr).status_code
        == 400
    )

    # Provider completes OTP handover -> taker can now submit food quality feedback
    handover_resp = client.post(
        f"/api/v1/provider/allocations/{rolled_alloc['id']}/handover",
        headers=p_hdr,
        json={"pickup_code": otp, "collected_meals": 18, "distributed_meals": 18},
    )
    assert handover_resp.status_code == 200

    provider_before = db_session.get(ProviderProfile, prov_profile_id)
    assert provider_before is not None
    quality_before = provider_before.quality_score

    fb_resp = client.post(
        f"/api/v1/taker/allocations/{rolled_alloc['id']}/feedback",
        headers=other_hdr,
        json={
            "freshness_rating": 5,
            "quality_rating": 5,
            "packaging_rating": 5,
            "accuracy_rating": 5,
            "comment": "Hot, clean, and accurately packed",
            "issue_reported": False,
        },
    )
    assert fb_resp.status_code == 201, fb_resp.text
    assert collect_keys(fb_resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    db_session.expire_all()
    provider_after = db_session.get(ProviderProfile, prov_profile_id)
    assert provider_after is not None
    assert provider_after.quality_score > quality_before

    # Duplicate feedback -> 409
    dup_fb = client.post(
        f"/api/v1/taker/allocations/{rolled_alloc['id']}/feedback",
        headers=other_hdr,
        json={
            "freshness_rating": 4,
            "quality_rating": 4,
            "packaging_rating": 4,
            "accuracy_rating": 4,
        },
    )
    assert dup_fb.status_code == 409

    # Batch 2: expired TTL during confirm -> 409 and automatic rollover
    b2 = client.post(
        "/api/v1/provider/batches",
        headers=p_hdr,
        json={
            "title": "Veg Biryani Pots",
            "dietary_type": "veg",
            "total_quantity": 16,
            "prepared_at": (now - timedelta(minutes=5)).isoformat(),
            "pickup_end": (now + timedelta(hours=3)).isoformat(),
            "pickup_address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
            "safety_confirmed": True,
        },
    ).json()

    assert (
        client.post(
            f"/api/v1/taker/batches/{b2['id']}/request",
            headers=veg_hdr,
            json={"requested_meals": 16, "urgency_level": "immediate", "needed_within_hours": 1.0},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/v1/taker/batches/{b2['id']}/request",
            headers=all_hdr,
            json={"requested_meals": 16, "urgency_level": "flexible", "needed_within_hours": 2.5},
        ).status_code
        == 201
    )

    b2_allocs = allocate_batch_requests(db_session, b2["id"], commit=True)
    assert len(b2_allocs) == 1
    b2_alloc = db_session.get(Allocation, b2_allocs[0].id)
    assert b2_alloc is not None
    b2_winner_hdr = veg_hdr if b2_alloc.taker_id == veg_profile_id else all_hdr
    b2_other_hdr = all_hdr if b2_alloc.taker_id == veg_profile_id else veg_hdr

    # Expire confirm TTL before confirm call
    b2_alloc.confirm_expires_at = utcnow() - timedelta(seconds=10)
    db_session.commit()

    expired_resp = client.post(
        f"/api/v1/taker/allocations/{b2_alloc.id}/confirm", headers=b2_winner_hdr
    )
    assert expired_resp.status_code == 409
    assert "expired" in expired_resp.json()["detail"].lower()

    # Other taker automatically receives the rolled-over batch 2 allocation
    b2_other_allocs = [
        a
        for a in client.get("/api/v1/taker/my-activity", headers=b2_other_hdr).json()["allocations"]
        if a["batch_id"] == b2["id"]
    ]
    assert len(b2_other_allocs) == 1
    assert b2_other_allocs[0]["status"] == "awaiting_confirmation"
