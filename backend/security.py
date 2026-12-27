"""Argon2id password hashing, JWT tokens, RBAC dependencies, and auth workflows."""

from __future__ import annotations

from collections.abc import Callable
from datetime import timedelta
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from config import settings
from database import get_db, utcnow
from dtos.auth_dtos import (
    ChangePasswordRequest,
    LoginRequest,
    MessageResponse,
    ProviderProfileSelf,
    RefreshRequest,
    RegisterRequest,
    TakerProfileSelf,
    TokenResponse,
    UserMeResponse,
)
from models import ProviderProfile, TakerProfile, User, UserRole
from repo import user_repo

password_hasher = PasswordHasher()
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(plain_password: str) -> str:
    return password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_access_token(user_id: int, role: UserRole) -> str:
    now = utcnow()
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role.value,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(user_id: int, role: UserRole) -> str:
    now = utcnow()
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role.value,
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str, expected_type: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if payload.get("type") != expected_type or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return payload


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_token(credentials.credentials, expected_type="access")
    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token subject",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = user_repo.get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended",
        )
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[..., User]:
    allowed = set(allowed_roles)

    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this portal",
            )
        return current_user

    return _dependency


def build_user_me(user: User) -> UserMeResponse:
    return UserMeResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at,
        provider_profile=(
            ProviderProfileSelf.model_validate(user.provider_profile)
            if user.provider_profile is not None
            else None
        ),
        taker_profile=(
            TakerProfileSelf.model_validate(user.taker_profile)
            if user.taker_profile is not None
            else None
        ),
    )


def register_user(db: Session, payload: RegisterRequest) -> TokenResponse:
    if payload.role == UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin self-registration is not allowed",
        )

    normalized_email = payload.email.strip().lower()
    if user_repo.get_user_by_email(db, normalized_email) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered",
        )

    user = user_repo.create_user(
        db,
        User(
            email=normalized_email,
            password_hash=hash_password(payload.password),
            full_name=payload.full_name.strip(),
            role=payload.role,
            is_active=True,
        ),
    )

    if payload.role == UserRole.provider:
        user_repo.create_provider_profile(
            db,
            ProviderProfile(
                user_id=user.id,
                organization_name=payload.organization_name.strip(),
                provider_type=payload.provider_type,
                contact_phone=payload.contact_phone.strip(),
                address=payload.address.strip(),
                latitude=payload.latitude,
                longitude=payload.longitude,
            ),
        )
    elif payload.role == UserRole.taker:
        user_repo.create_taker_profile(
            db,
            TakerProfile(
                user_id=user.id,
                organization_name=payload.organization_name.strip(),
                taker_type=payload.taker_type,
                contact_phone=payload.contact_phone.strip(),
                address=payload.address.strip(),
                latitude=payload.latitude,
                longitude=payload.longitude,
                service_radius_km=payload.service_radius_km,
                typical_beneficiaries=payload.typical_beneficiaries,
                max_capacity_meals=payload.max_capacity_meals,
                accepted_categories=[
                    c.strip().lower() for c in payload.accepted_categories if c.strip()
                ],
                accepts_veg=payload.accepts_veg,
                accepts_non_veg=payload.accepts_non_veg,
                is_verified=True,
            ),
        )

    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=build_user_me(user),
    )


def login_user(db: Session, payload: LoginRequest) -> TokenResponse:
    normalized_email = payload.email.strip().lower()
    user = user_repo.get_user_by_email(db, normalized_email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended",
        )

    if payload.expected_role is not None and user.role != payload.expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Account role '{user.role.value}' cannot sign in on the "
                f"'{payload.expected_role.value}' portal"
            ),
        )

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=build_user_me(user),
    )


def refresh_user_tokens(db: Session, payload: RefreshRequest) -> TokenResponse:
    decoded = decode_token(payload.refresh_token, expected_type="refresh")
    try:
        user_id = int(decoded["sub"])
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token subject",
        ) from exc

    user = user_repo.get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended",
        )

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=create_refresh_token(user.id, user.role),
        user=build_user_me(user),
    )


def change_user_password(
    db: Session, user: User, payload: ChangePasswordRequest
) -> MessageResponse:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    user.password_hash = hash_password(payload.new_password)
    from service.allocator import log_audit

    log_audit(
        db,
        action="user.password_changed",
        target_type="user",
        target_id=user.id,
        actor=user,
        reason="User changed account password",
    )
    db.commit()
    return MessageResponse(message="Password updated successfully")
