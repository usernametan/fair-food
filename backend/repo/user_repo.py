"""Database queries for users, provider profiles, and taker profiles."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from models import ProviderProfile, TakerProfile, User


def get_user_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email))


def list_all_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.id.asc())).all())


def count_users(db: Session) -> int:
    return int(db.scalar(select(func.count(User.id))) or 0)


def create_user(db: Session, user: User) -> User:
    db.add(user)
    db.flush()
    return user


def get_provider_by_id(db: Session, provider_id: int) -> ProviderProfile | None:
    return db.get(ProviderProfile, provider_id)


def get_provider_by_user_id(db: Session, user_id: int) -> ProviderProfile | None:
    return db.scalar(select(ProviderProfile).where(ProviderProfile.user_id == user_id))


def list_all_providers(db: Session) -> list[ProviderProfile]:
    return list(db.scalars(select(ProviderProfile).order_by(ProviderProfile.id.asc())).all())


def create_provider_profile(db: Session, profile: ProviderProfile) -> ProviderProfile:
    db.add(profile)
    db.flush()
    return profile


def get_taker_by_id(db: Session, taker_id: int) -> TakerProfile | None:
    return db.get(TakerProfile, taker_id)


def get_taker_by_user_id(db: Session, user_id: int) -> TakerProfile | None:
    return db.scalar(select(TakerProfile).where(TakerProfile.user_id == user_id))


def list_all_takers(db: Session) -> list[TakerProfile]:
    return list(db.scalars(select(TakerProfile).order_by(TakerProfile.id.asc())).all())


def create_taker_profile(db: Session, profile: TakerProfile) -> TakerProfile:
    db.add(profile)
    db.flush()
    return profile
