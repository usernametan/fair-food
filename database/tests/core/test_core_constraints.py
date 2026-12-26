"""Core database constraint, partial unique index, and enum contract tests.

Owner: Person A (database/tests/core/)
Runs static SQL contract checks unconditionally and live PostgreSQL constraint
tests whenever DATABASE_URL points to a PostgreSQL 16 + PostGIS instance.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import re

import pytest

CORE_SCHEMA_DIR = Path(__file__).resolve().parents[2] / "schema" / "core"
CORE_SQL_FILES = (
    CORE_SCHEMA_DIR / "01_identity.sql",
    CORE_SCHEMA_DIR / "02_marketplace.sql",
    CORE_SCHEMA_DIR / "03_allocations.sql",
    CORE_SCHEMA_DIR / "04_indexes.sql",
)


# ---------------------------------------------------------------------------
# Static SQL contract validation (no live database required)
# ---------------------------------------------------------------------------


def _load_core_sql() -> str:
    return "\n".join(path.read_text(encoding="utf-8") for path in CORE_SQL_FILES)


def test_core_sql_files_exist_and_balance() -> None:
    for path in CORE_SQL_FILES:
        assert path.exists(), f"Missing core SQL file: {path}"
        content = path.read_text(encoding="utf-8")
        assert content.count("$$") % 2 == 0, f"Unbalanced $$ quotes in {path.name}"
        assert content.count("(") == content.count(")"), (
            f"Unbalanced parentheses in {path.name}"
        )


def test_core_tables_and_triggers_present() -> None:
    sql = _load_core_sql()
    required_tables = (
        "public.users",
        "public.provider_profiles",
        "public.taker_profiles",
        "public.refresh_tokens",
        "public.food_batches",
        "public.batch_requests",
        "public.allocations",
    )
    for table in required_tables:
        assert f"CREATE TABLE IF NOT EXISTS {table}" in sql, f"Missing {table}"

    assert "CREATE OR REPLACE FUNCTION public.set_updated_at()" in sql
    assert "CREATE OR REPLACE FUNCTION public.sync_location_from_latlon()" in sql
    assert "CREATE OR REPLACE FUNCTION public.sync_pickup_location_from_latlon()" in sql


def test_required_check_constraints_and_partial_index_present() -> None:
    sql = _load_core_sql()
    required_constraints = (
        "ck_users_email_lowercase",
        "ck_users_role",
        "ck_provider_quality_score",
        "ck_taker_max_capacity",
        "ck_taker_service_radius",
        "ck_taker_accepted_categories_array",
        "ck_refresh_tokens_expiry",
        "ck_food_batches_total_qty",
        "ck_food_batches_remaining_qty",
        "ck_food_batches_pickup_after_prep",
        "ck_food_batches_window_within_pickup",
        "uq_batch_request_taker",
        "ck_allocations_allocated_meals",
        "ck_allocations_otp_failed_attempts",
        "ck_allocations_collected_meals",
        "ck_allocations_distributed_meals",
        "uq_active_allocation_per_batch_taker",
    )
    for name in required_constraints:
        assert name in sql, f"Missing constraint/index: {name}"

    # Ensure no hardcoded passwords or raw secrets appear in DDL
    assert not re.search(r"PASSWORD\s+'[^']{4,}'", sql, re.IGNORECASE)


def test_spatial_and_hot_path_indexes_declared() -> None:
    indexes_sql = (CORE_SCHEMA_DIR / "04_indexes.sql").read_text(encoding="utf-8")
    expected_indexes = (
        "idx_provider_profiles_location_gist",
        "idx_taker_profiles_location_gist",
        "idx_food_batches_pickup_location_gist",
        "idx_taker_profiles_accepted_categories_gin",
        "idx_batches_due_open",
        "idx_batches_open_live",
        "idx_batches_past_pickup",
        "idx_requests_batch_status_created",
        "idx_allocations_batch_status",
        "idx_allocations_taker_status_created",
        "idx_allocations_expiring",
        "idx_refresh_tokens_active_user",
    )
    for idx in expected_indexes:
        assert f"CREATE INDEX IF NOT EXISTS {idx}" in indexes_sql, f"Missing index {idx}"


# ---------------------------------------------------------------------------
# Live PostgreSQL constraint tests (auto-skipped when DATABASE_URL is unset)
# ---------------------------------------------------------------------------


@pytest.fixture()
def pg_conn():
    url = os.getenv("DATABASE_URL", "")
    if not url.startswith("postgresql"):
        pytest.skip("Set DATABASE_URL=postgresql://... to run live PostgreSQL constraint tests")
    psycopg = pytest.importorskip("psycopg")
    dsn = url.replace("postgresql+psycopg://", "postgresql://", 1)
    with psycopg.connect(dsn) as conn:
        conn.autocommit = False
        try:
            yield conn
        finally:
            conn.rollback()


def _seed_core_fixtures(conn) -> tuple[int, int, int, int]:
    """Insert one provider, one taker, and one valid open batch inside a rolled-back tx."""
    now = datetime.now(timezone.utc)
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO public.users (email, password_hash, full_name, role)
            VALUES ('prov_test@example.com', 'hash_p', 'Provider Test', 'provider')
            RETURNING id
            """
        )
        p_user_id = cur.fetchone()[0]
        cur.execute(
            """
            INSERT INTO public.provider_profiles (user_id, organization_name, latitude, longitude)
            VALUES (%s, 'Test Hotel', 12.97, 77.60)
            RETURNING id
            """,
            (p_user_id,),
        )
        provider_id = cur.fetchone()[0]

        cur.execute(
            """
            INSERT INTO public.users (email, password_hash, full_name, role)
            VALUES ('taker_test@example.com', 'hash_t', 'Taker Test', 'taker')
            RETURNING id
            """
        )
        t_user_id = cur.fetchone()[0]
        cur.execute(
            """
            INSERT INTO public.taker_profiles (user_id, organization_name, latitude, longitude)
            VALUES (%s, 'Test NGO', 12.98, 77.61)
            RETURNING id
            """,
            (t_user_id,),
        )
        taker_id = cur.fetchone()[0]

        cur.execute(
            """
            INSERT INTO public.food_batches (
                provider_id, title, dietary_type, total_quantity, remaining_quantity,
                prepared_at, pickup_end, request_window_ends_at,
                pickup_address, latitude, longitude, safety_confirmed
            )
            VALUES (%s, 'Veg Pulao', 'veg', 100, 100, %s, %s, %s, 'MG Road', 12.97, 77.60, TRUE)
            RETURNING id
            """,
            (
                provider_id,
                now - timedelta(minutes=15),
                now + timedelta(hours=3),
                now + timedelta(minutes=10),
            ),
        )
        batch_id = cur.fetchone()[0]
    return p_user_id, provider_id, taker_id, batch_id


def test_email_lowercase_and_role_checks(pg_conn) -> None:
    psycopg = pytest.importorskip("psycopg")
    with pg_conn.cursor() as cur:
        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute("SAVEPOINT sp1")
            cur.execute(
                """
                INSERT INTO public.users (email, password_hash, full_name, role)
                VALUES ('Upper@Example.com', 'h', 'Bad Email', 'provider')
                """
            )
        cur.execute("ROLLBACK TO SAVEPOINT sp1")

        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute("SAVEPOINT sp2")
            cur.execute(
                """
                INSERT INTO public.users (email, password_hash, full_name, role)
                VALUES ('badrole@example.com', 'h', 'Bad Role', 'superuser')
                """
            )
        cur.execute("ROLLBACK TO SAVEPOINT sp2")


def test_batch_quantity_and_date_invariants(pg_conn) -> None:
    psycopg = pytest.importorskip("psycopg")
    _, provider_id, _, _ = _seed_core_fixtures(pg_conn)
    now = datetime.now(timezone.utc)
    with pg_conn.cursor() as cur:
        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute("SAVEPOINT sp_qty")
            cur.execute(
                """
                INSERT INTO public.food_batches (
                    provider_id, title, dietary_type, total_quantity, remaining_quantity,
                    prepared_at, pickup_end, request_window_ends_at,
                    pickup_address, latitude, longitude
                )
                VALUES (%s, 'Over', 'veg', 50, 60, %s, %s, %s, 'Addr', 12.97, 77.60)
                """,
                (provider_id, now, now + timedelta(hours=2), now + timedelta(minutes=10)),
            )
        cur.execute("ROLLBACK TO SAVEPOINT sp_qty")

        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute("SAVEPOINT sp_date")
            cur.execute(
                """
                INSERT INTO public.food_batches (
                    provider_id, title, dietary_type, total_quantity, remaining_quantity,
                    prepared_at, pickup_end, request_window_ends_at,
                    pickup_address, latitude, longitude
                )
                VALUES (%s, 'Bad Date', 'veg', 50, 50, %s, %s, %s, 'Addr', 12.97, 77.60)
                """,
                (provider_id, now, now - timedelta(minutes=5), now - timedelta(minutes=10)),
            )
        cur.execute("ROLLBACK TO SAVEPOINT sp_date")


def test_allocation_partial_unique_index_and_meal_bounds(pg_conn) -> None:
    psycopg = pytest.importorskip("psycopg")
    _, _, taker_id, batch_id = _seed_core_fixtures(pg_conn)
    with pg_conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO public.allocations (batch_id, taker_id, allocated_meals, pickup_code, status)
            VALUES (%s, %s, 40, '1234', 'declined')
            """,
            (batch_id, taker_id),
        )
        # Re-allocation after 'declined' must succeed
        cur.execute(
            """
            INSERT INTO public.allocations (batch_id, taker_id, allocated_meals, pickup_code, status)
            VALUES (%s, %s, 40, '5678', 'awaiting_confirmation')
            """,
            (batch_id, taker_id),
        )
        # Second active allocation for the same (batch, taker) must fail
        with pytest.raises(psycopg.errors.UniqueViolation):
            cur.execute("SAVEPOINT sp_dup")
            cur.execute(
                """
                INSERT INTO public.allocations (batch_id, taker_id, allocated_meals, pickup_code, status)
                VALUES (%s, %s, 20, '9999', 'confirmed')
                """,
                (batch_id, taker_id),
            )
        cur.execute("ROLLBACK TO SAVEPOINT sp_dup")

        # distributed_meals > collected_meals must fail
        with pytest.raises(psycopg.errors.CheckViolation):
            cur.execute("SAVEPOINT sp_dist")
            cur.execute(
                """
                UPDATE public.allocations
                SET collected_meals = 30, distributed_meals = 35
                WHERE batch_id = %s AND taker_id = %s AND status = 'awaiting_confirmation'
                """,
                (batch_id, taker_id),
            )
        cur.execute("ROLLBACK TO SAVEPOINT sp_dist")
