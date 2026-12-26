"""Auth & RBAC tests: Argon2id, JWT access/refresh, role-isolated login, zero score leaks."""

from __future__ import annotations

from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from models import User, UserRole
from repo import user_repo
from security import hash_password, require_roles, verify_password
from tests.conftest import FORBIDDEN_ENGINE_KEYS, collect_keys


def test_argon2_password_hashing() -> None:
    hashed = hash_password("SuperSecret123!")
    assert hashed.startswith("$argon2")
    assert verify_password("SuperSecret123!", hashed) is True
    assert verify_password("WrongPassword!", hashed) is False


def test_admin_self_registration_blocked_and_input_validation(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "evil_admin@example.com",
            "password": "Password123!",
            "full_name": "Evil Admin",
            "role": "admin",
            "organization_name": "Admin HQ",
            "latitude": 12.97,
            "longitude": 77.59,
        },
    )
    assert resp.status_code == 403

    # Blank organization name rejected
    blank_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "blank@example.com",
            "password": "Password123!",
            "full_name": "Chef",
            "role": "provider",
            "organization_name": "   ",
            "latitude": 12.97,
            "longitude": 77.59,
        },
    )
    assert blank_resp.status_code == 422

    # Taker accepting neither veg nor non-veg rejected
    no_diet_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "nodiet@example.com",
            "password": "Password123!",
            "full_name": "Volunteer",
            "role": "taker",
            "organization_name": "Zero Diet NGO",
            "latitude": 12.97,
            "longitude": 77.59,
            "accepts_veg": False,
            "accepts_non_veg": False,
        },
    )
    assert no_diet_resp.status_code == 422


def test_provider_and_taker_auth_refresh_and_role_isolation(
    client: TestClient, admin_user: User
) -> None:
    prov_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "hotel@example.com",
            "password": "Password123!",
            "full_name": "Chef Rao",
            "role": "provider",
            "organization_name": "Grand Hotel",
            "provider_type": "hotel",
            "contact_phone": "9999900001",
            "address": "MG Road",
            "latitude": 12.975,
            "longitude": 77.605,
        },
    )
    assert prov_resp.status_code == 201
    prov_data = prov_resp.json()
    assert collect_keys(prov_data).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Duplicate email -> 409
    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "email": "HOTEL@example.com",
                "password": "Password123!",
                "full_name": "Chef Two",
                "role": "provider",
                "organization_name": "Other Hotel",
                "latitude": 12.97,
                "longitude": 77.59,
            },
        ).status_code
        == 409
    )

    taker_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "ngo@example.com",
            "password": "Password123!",
            "full_name": "Asha Volunteer",
            "role": "taker",
            "organization_name": "Hope Kitchen",
            "taker_type": "community_kitchen",
            "latitude": 12.978,
            "longitude": 77.640,
            "service_radius_km": 15.0,
            "max_capacity_meals": 80,
        },
    )
    assert taker_resp.status_code == 201
    assert collect_keys(taker_resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)

    # Wrong-role login blocked with 403
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "email": "hotel@example.com",
                "password": "Password123!",
                "expected_role": "taker",
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "email": "ngo@example.com",
                "password": "Password123!",
                "expected_role": "admin",
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "email": admin_user.email,
                "password": "AdminPass123!",
                "expected_role": "admin",
            },
        ).status_code
        == 200
    )

    refresh_resp = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": prov_data["refresh_token"]}
    )
    assert refresh_resp.status_code == 200
    new_access = refresh_resp.json()["access_token"]

    assert client.post("/api/v1/auth/refresh", json={"refresh_token": new_access}).status_code == 401
    assert (
        client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {prov_data['refresh_token']}"},
        ).status_code
        == 401
    )

    me_resp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {new_access}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "hotel@example.com"
    assert collect_keys(me_resp.json()).isdisjoint(FORBIDDEN_ENGINE_KEYS)


def test_suspended_user_and_rbac(
    client: TestClient, db_session: Session, admin_user: User
) -> None:
    @client.app.get("/_test_admin_only")  # type: ignore[union-attr]
    def _admin_only(user: User = Depends(require_roles(UserRole.admin))) -> dict[str, str]:
        return {"email": user.email}

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "p2@example.com",
            "password": "Password123!",
            "full_name": "P2",
            "role": "provider",
            "organization_name": "Cafe Two",
            "latitude": 12.97,
            "longitude": 77.59,
        },
    )
    prov_token = reg.json()["access_token"]
    prov_id = reg.json()["user"]["id"]

    assert (
        client.get("/_test_admin_only", headers={"Authorization": f"Bearer {prov_token}"}).status_code
        == 403
    )

    admin_token = client.post(
        "/api/v1/auth/login",
        json={"email": admin_user.email, "password": "AdminPass123!"},
    ).json()["access_token"]
    assert (
        client.get("/_test_admin_only", headers={"Authorization": f"Bearer {admin_token}"}).status_code
        == 200
    )

    user_obj = user_repo.get_user_by_id(db_session, prov_id)
    assert user_obj is not None
    user_obj.is_active = False
    db_session.commit()

    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {prov_token}"}).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "p2@example.com", "password": "Password123!"},
        ).status_code
        == 403
    )
