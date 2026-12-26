"""Alembic revision-chain, cascade behavior, and RLS tenant-isolation tests.

Owner: Person A (database/tests/core/)
Static tests run unconditionally; live tests run when DATABASE_URL points to PostgreSQL.
"""

from __future__ import annotations

import ast
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import subprocess
import sys

import pytest

DB_ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS_DIR = DB_ROOT / "migrations"
VERSIONS_DIR = MIGRATIONS_DIR / "versions"
RLS_SQL_PATH = DB_ROOT / "infra" / "03_rls_policies.sql"


# ---------------------------------------------------------------------------
# Static migration & RLS contract tests (no live database required)
# ---------------------------------------------------------------------------


def _parse_revision_metadata(py_file: Path) -> tuple[str, str | None, set[str]]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    revision = ""
    down_revision: str | None = None
    funcs: set[str] = set()
    for node in tree.body:
        if isinstance(node, ast.FunctionDef):
            funcs.add(node.name)
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
            if node.target.id == "revision" and isinstance(node.value, ast.Constant):
                revision = str(node.value.value)
            elif node.target.id == "down_revision" and isinstance(node.value, ast.Constant):
                down_revision = node.value.value
    return revision, down_revision, funcs


def test_alembic_linear_revision_chain() -> None:
    files = sorted(VERSIONS_DIR.glob("*.py"))
    assert len(files) == 3, f"Expected 3 migrations, found {len(files)}"

    chain: dict[str, str | None] = {}
    for file in files:
        rev, down_rev, funcs = _parse_revision_metadata(file)
        assert rev, f"Missing revision in {file.name}"
        assert {"upgrade", "downgrade"}.issubset(funcs), (
            f"{file.name} must define both upgrade() and downgrade()"
        )
        chain[rev] = down_rev

    assert chain == {
        "0001_baseline_schema": None,
        "0002_hardening_and_telemetry": "0001_baseline_schema",
        "0003_postgis_and_rls": "0002_hardening_and_telemetry",
    }


def test_rls_sql_enables_all_tenant_tables_and_hides_requests_from_providers() -> None:
    sql = RLS_SQL_PATH.read_text(encoding="utf-8")
    for table in (
        "provider_profiles",
        "taker_profiles",
        "food_batches",
        "batch_requests",
        "allocations",
    ):
        assert f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;" in sql

    # Providers must NEVER have a SELECT policy on batch_requests (strict privacy rule)
    req_section = sql.split("-- 4. batch_requests")[1].split("-- 5. allocations")[0]
    assert "provider" not in req_section.lower() or "CANNOT read" in req_section
    assert "current_provider_id()" not in req_section
    # Helpers must use transaction-local current_setting(..., TRUE)
    assert "current_setting('app.current_user_id', TRUE)" in sql
    assert "current_setting('app.current_role', TRUE)" in sql


def test_rls_migration_matches_policy_tables() -> None:
    mig_text = (VERSIONS_DIR / "0003_postgis_and_rls.py").read_text(encoding="utf-8")
    for table in (
        "provider_profiles",
        "taker_profiles",
        "food_batches",
        "batch_requests",
        "allocations",
    ):
        assert f'"{table}"' in mig_text
    assert "sync_location_from_latlon" in mig_text
    assert "sync_pickup_location_from_latlon" in mig_text
    assert "idx_food_batches_pickup_location_gist" in mig_text


def test_roles_sql_never_grants_secret_columns_to_analytics() -> None:
    roles_sql = (DB_ROOT / "infra" / "02_roles_and_grants.sql").read_text(encoding="utf-8")
    analytics_block = roles_sql.split("5. fairfood_analytics")[1]
    assert "REVOKE ALL ON TABLE public.refresh_tokens FROM fairfood_analytics;" in analytics_block
    assert "password_hash" not in analytics_block.split("GRANT SELECT")[1]
    assert "pickup_code" not in analytics_block.split("GRANT SELECT")[2]


# ---------------------------------------------------------------------------
# Live PostgreSQL migration, cascade, and RLS tests (skipped if DATABASE_URL unset)
# ---------------------------------------------------------------------------


@pytest.fixture()
def pg_conn():
    url = os.getenv("DATABASE_URL", "")
    if not url.startswith("postgresql"):
        pytest.skip("Set DATABASE_URL=postgresql://... to run live migration/RLS tests")
    psycopg = pytest.importorskip("psycopg")
    dsn = url.replace("postgresql+psycopg://", "postgresql://", 1)
    with psycopg.connect(dsn) as conn:
        conn.autocommit = False
        try:
            yield conn
        finally:
            conn.rollback()


def test_alembic_roundtrip_upgrade_downgrade() -> None:
    url = os.getenv("DATABASE_URL", "")
    if not url.startswith("postgresql"):
        pytest.skip("Set DATABASE_URL=postgresql://... to run live Alembic round-trip")
    pytest.importorskip("alembic")

    ini_path = str(MIGRATIONS_DIR / "alembic.ini")
    env = {**os.environ, "DATABASE_URL": url}
    for cmd in ("upgrade head", "downgrade base", "upgrade head"):
        subprocess.run(
            [sys.executable, "-m", "alembic", "-c", ini_path, *cmd.split()],
            check=True,
            env=env,
        )


def test_fk_cascade_and_set_null_behavior(pg_conn) -> None:
    now = datetime.now(timezone.utc)
    with pg_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO public.users (email, password_hash, full_name, role) "
            "VALUES ('cas_p@example.com', 'h', 'P', 'provider') RETURNING id"
        )
        p_uid = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO public.provider_profiles (user_id, organization_name, latitude, longitude) "
            "VALUES (%s, 'Cascade Hotel', 12.97, 77.60) RETURNING id",
            (p_uid,),
        )
        pid = cur.fetchone()[0]

        cur.execute(
            "INSERT INTO public.users (email, password_hash, full_name, role) "
            "VALUES ('cas_t@example.com', 'h', 'T', 'taker') RETURNING id"
        )
        t_uid = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO public.taker_profiles (user_id, organization_name, latitude, longitude) "
            "VALUES (%s, 'Cascade NGO', 12.98, 77.61) RETURNING id",
            (t_uid,),
        )
        tid = cur.fetchone()[0]

        cur.execute(
            """
            INSERT INTO public.food_batches (
                provider_id, title, dietary_type, total_quantity, remaining_quantity,
                prepared_at, pickup_end, request_window_ends_at,
                pickup_address, latitude, longitude, safety_confirmed
            )
            VALUES (%s, 'Meals', 'veg', 60, 60, %s, %s, %s, 'Addr', 12.97, 77.60, TRUE)
            RETURNING id
            """,
            (pid, now - timedelta(minutes=10), now + timedelta(hours=2), now + timedelta(minutes=10)),
        )
        bid = cur.fetchone()[0]

        cur.execute(
            """
            INSERT INTO public.batch_requests (batch_id, taker_id, requested_meals, needed_by)
            VALUES (%s, %s, 40, %s) RETURNING id
            """,
            (bid, tid, now + timedelta(hours=1)),
        )
        rid = cur.fetchone()[0]

        cur.execute(
            """
            INSERT INTO public.allocations (batch_id, request_id, taker_id, allocated_meals, pickup_code)
            VALUES (%s, %s, %s, 40, '4321') RETURNING id
            """,
            (bid, rid, tid),
        )
        aid = cur.fetchone()[0]

        # Deleting batch_request must SET NULL on allocations.request_id, NOT delete allocation
        cur.execute("DELETE FROM public.batch_requests WHERE id = %s", (rid,))
        cur.execute("SELECT request_id FROM public.allocations WHERE id = %s", (aid,))
        assert cur.fetchone()[0] is None

        # Deleting provider user must CASCADE delete profile, batch, and allocation
        cur.execute("DELETE FROM public.users WHERE id = %s", (p_uid,))
        cur.execute("SELECT COUNT(*) FROM public.allocations WHERE id = %s", (aid,))
        assert cur.fetchone()[0] == 0


def test_rls_isolates_provider_and_taker_rows(pg_conn) -> None:
    now = datetime.now(timezone.utc)
    with pg_conn.cursor() as cur:
        cur.execute("SET LOCAL app.current_role = 'system'")
        cur.execute(
            "INSERT INTO public.users (email, password_hash, full_name, role) "
            "VALUES ('rls_p1@example.com', 'h', 'P1', 'provider') RETURNING id"
        )
        p1_uid = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO public.provider_profiles (user_id, organization_name, latitude, longitude) "
            "VALUES (%s, 'P1 Org', 12.97, 77.60) RETURNING id",
            (p1_uid,),
        )
        p1_id = cur.fetchone()[0]
        cur.execute(
            """
            INSERT INTO public.food_batches (
                provider_id, title, dietary_type, total_quantity, remaining_quantity,
                prepared_at, pickup_end, request_window_ends_at,
                pickup_address, latitude, longitude, safety_confirmed
            )
            VALUES (%s, 'P1 Draft', 'veg', 30, 30, %s, %s, %s, 'Addr1', 12.97, 77.60, FALSE)
            RETURNING id
            """,
            (p1_id, now - timedelta(minutes=5), now + timedelta(hours=2), now + timedelta(minutes=10)),
        )
        draft_bid = cur.fetchone()[0]

        # Switch to a different provider user ID (must NOT see P1's draft batch)
        cur.execute("SET LOCAL ROLE fairfood_app")
        cur.execute("SET LOCAL app.current_role = 'provider'")
        cur.execute(f"SET LOCAL app.current_user_id = '{p1_uid + 99999}'")
        cur.execute("SELECT COUNT(*) FROM public.food_batches WHERE id = %s", (draft_bid,))
        assert cur.fetchone()[0] == 0

        # Switch to a taker (must NOT see unconfirmed safety_confirmed=FALSE draft batch)
        cur.execute("SET LOCAL app.current_role = 'taker'")
        cur.execute("SELECT COUNT(*) FROM public.food_batches WHERE id = %s", (draft_bid,))
        assert cur.fetchone()[0] == 0
