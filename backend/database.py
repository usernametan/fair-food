"""SQLAlchemy 2.0 engine, session factory, Base, and PostgreSQL/SQLite portability helpers."""

from __future__ import annotations

from collections.abc import Generator
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, Select, create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.types import TypeDecorator

from config import settings


class UTCDateTime(TypeDecorator[datetime]):
    """Stores timezone-aware UTC datetimes cleanly in both SQLite and PostgreSQL."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Any) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    def process_result_value(self, value: datetime | None, dialect: Any) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


def _configure_sqlite(dbapi_connection: Any, _connection_record: Any) -> None:
    cursor = dbapi_connection.cursor()
    try:
        try:
            cursor.execute("PRAGMA journal_mode=WAL")
        except Exception:
            pass
        cursor.execute("PRAGMA foreign_keys=ON")
    finally:
        cursor.close()


def create_db_engine(database_url: str | None = None) -> Engine:
    url = database_url or settings.effective_database_url
    is_sqlite = url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    db_engine = create_engine(
        url,
        connect_args=connect_args,
        future=True,
        pool_pre_ping=not is_sqlite,
    )
    if is_sqlite:
        event.listen(db_engine, "connect", _configure_sqlite)
    return db_engine


engine = create_db_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def init_db_tables(target_engine: Engine | None = None) -> None:
    """Create all database tables using SQLAlchemy Base.metadata.create_all."""
    import models  # noqa: F401 - register all ORM models on Base.metadata

    Base.metadata.create_all(bind=target_engine or engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def with_row_lock(stmt: Select[Any], db: Session) -> Select[Any]:
    """Apply SELECT ... FOR UPDATE on dialects that support it (e.g. PostgreSQL)."""
    bind = db.get_bind()
    if bind is not None and bind.dialect.name != "sqlite":
        return stmt.with_for_update()
    return stmt


def apply_rls_context(db: Session, *, user_id: int | None, role: str) -> None:
    """Set transaction-local PostgreSQL RLS GUCs (safe no-op on SQLite)."""
    bind = db.get_bind()
    if bind is None or bind.dialect.name != "postgresql":
        return
    uid_str = "" if user_id is None else str(int(user_id))
    db.execute(
        text("SELECT set_config('app.current_user_id', :uid, true)"),
        {"uid": uid_str},
    )
    db.execute(
        text("SELECT set_config('app.current_role', :role, true)"),
        {"role": role.strip().lower()},
    )
