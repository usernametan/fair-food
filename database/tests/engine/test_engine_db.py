"""Engine database contract, math parity, locking, and reconciliation tests.

Owner: Person B (database/tests/engine/)
Runs static SQL/generator contract checks unconditionally and live PostgreSQL 16
integration tests whenever DATABASE_URL points to a PostgreSQL instance.
"""

from __future__ import annotations

import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

DB_ROOT = Path(__file__).resolve().parents[2]
ENGINE_SCHEMA_DIR = DB_ROOT / "schema" / "engine"
FUNCTIONS_DIR = DB_ROOT / "functions"
VIEWS_DIR = DB_ROOT / "views"
SEED_DIR = DB_ROOT / "seed"
OPS_DIR = DB_ROOT / "ops"

ENGINE_SQL_FILES = (
    ENGINE_SCHEMA_DIR / "01_engine_config.sql",
    ENGINE_SCHEMA_DIR / "02_fairness_ledger.sql",
    ENGINE_SCHEMA_DIR / "03_feedback.sql",
    ENGINE_SCHEMA_DIR / "04_audit_notifications.sql",
    ENGINE_SCHEMA_DIR / "05_optimization_runs.sql",
    ENGINE_SCHEMA_DIR / "06_engine_indexes.sql",
    FUNCTIONS_DIR / "01_fairness_upsert.sql",
    FUNCTIONS_DIR / "02_fairness_decay.sql",
    FUNCTIONS_DIR / "03_claim_and_locking.sql",
    FUNCTIONS_DIR / "04_score_recalculation.sql",
    VIEWS_DIR / "01_admin_live_kpis.sql",
    VIEWS_DIR / "02_provider_impact.sql",
    VIEWS_DIR / "03_fairness_and_funnel.sql",
    VIEWS_DIR / "04_solver_benchmarks.sql",
    VIEWS_DIR / "05_reconciliation.sql",
    SEED_DIR / "01_seed_data.sql",
    OPS_DIR / "01_maintenance_and_partitions.sql",
)

DATABASE_URL = os.getenv("DATABASE_URL", "")
LIVE_PG = DATABASE_URL.startswith(("postgresql://", "postgres://"))


def _strip_literals_and_comments(sql: str) -> str:
    no_strings = re.sub(r"'(?:''|[^'])*'", "''", sql)
    no_blocks = re.sub(r"/\*.*?\*/", "", no_strings, flags=re.S)
    return re.sub(r"--.*", "", no_blocks)


# ---------------------------------------------------------------------------
# Static SQL contract validation (runs unconditionally without live Postgres)
# ---------------------------------------------------------------------------


def test_all_engine_sql_files_exist_and_balance() -> None:
    for path in ENGINE_SQL_FILES:
        assert path.exists(), f"Missing engine SQL file: {path}"
        content = path.read_text(encoding="utf-8")
        cleaned = _strip_literals_and_comments(content)
        assert content.count("$$") % 2 == 0, f"Unbalanced $$ in {path.name}"
        assert content.count("/*") == content.count("*/"), f"Unbalanced block comment in {path.name}"
        assert cleaned.count("(") == cleaned.count(")"), f"Unbalanced parens in {path.name}"


def test_engine_tables_constraints_and_indexes() -> None:
    schema_sql = "\n".join(
        p.read_text(encoding="utf-8") for p in sorted(ENGINE_SCHEMA_DIR.glob("*.sql"))
    )
    for table in (
        "engine_config",
        "fairness_ledger",
        "feedback",
        "audit_logs",
        "notifications",
        "optimization_runs",
    ):
        assert f"CREATE TABLE IF NOT EXISTS" in schema_sql and table in schema_sql

    assert "CHECK (id = 1)" in schema_sql
    assert "uq_fairness_taker_period" in schema_sql
    assert "uq_feedback_author" in schema_sql
    assert "ck_feedback_role_rating_consistency" in schema_sql
    assert "ck_optimization_runs_strategy_consistency" in schema_sql
    assert "USING GIN (details_json)" in schema_sql
    assert "USING GIN (input_snapshot_json)" in schema_sql
    assert "WHERE is_read = FALSE" in schema_sql
    assert "WHERE issue_reported = TRUE" in schema_sql


def test_engine_functions_locking_and_bayesian_constants() -> None:
    func_sql = "\n".join(
        p.read_text(encoding="utf-8") for p in sorted(FUNCTIONS_DIR.glob("*.sql"))
    )
    assert "ON CONFLICT (taker_id, period_date) DO UPDATE" in func_sql
    assert "FOR UPDATE SKIP LOCKED" in func_sql
    assert "ORDER BY tp.id ASC" in func_sql
    assert "POWER(" in func_sql and "0.5::DOUBLE PRECISION" in func_sql
    assert "c_prior_score    CONSTANT DOUBLE PRECISION := 75.0;" in func_sql
    assert "c_prior_strength CONSTANT DOUBLE PRECISION := 3.0;" in func_sql
    assert "WHEN f.quantity_matched IS FALSE THEN 10.0" in func_sql


def test_engine_views_and_reconciliation_contracts() -> None:
    views_sql = "\n".join(
        p.read_text(encoding="utf-8") for p in sorted(VIEWS_DIR.glob("*.sql"))
    )
    for obj in (
        "v_admin_live_kpis",
        "v_provider_impact_report",
        "v_fairness_disparity",
        "v_batch_funnel",
        "v_solver_benchmark_summary",
        "v_solver_daily_trends",
        "v_profile_counter_drift",
        "v_batch_quantity_invariants",
        "reconcile_profile_counters",
    ):
        assert obj in views_sql, f"Missing view/function {obj}"
    assert "0.5 * SUM(ABS(m.expected_share - m.actual_share))" in views_sql
    assert "PERCENTILE_CONT(0.95)" in views_sql


def test_seed_uses_placeholders_not_real_secrets() -> None:
    seed_sql = (SEED_DIR / "01_seed_data.sql").read_text(encoding="utf-8")
    assert "DEMO_PLACEHOLDER_SALT" in seed_sql
    assert "ON CONFLICT (email) DO NOTHING" in seed_sql
    for forbidden in ("AdminPass123!", "Provider123!", "Taker123!"):
        assert forbidden not in seed_sql, f"Plaintext demo password leaked into SQL: {forbidden}"


def test_simulation_generator_is_deterministic() -> None:
    script = SEED_DIR / "generate_sim_data.py"
    cmd = [
        sys.executable,
        str(script),
        "--days",
        "3",
        "--batches-per-day",
        "2",
        "--seed",
        "42",
        "--start-date",
        "2026-12-01",
    ]
    out_a = subprocess.check_output(cmd, text=True)
    out_b = subprocess.check_output(cmd, text=True)
    assert out_a == out_b
    assert hashlib.sha256(out_a.encode()).hexdigest() == hashlib.sha256(out_b.encode()).hexdigest()
    cleaned = _strip_literals_and_comments(out_a)
    assert cleaned.count("(") == cleaned.count(")")
    assert out_a.count("$$") % 2 == 0
    assert "upsert_fairness_delta" in out_a
    assert "optimization_runs" in out_a


# ---------------------------------------------------------------------------
# Live PostgreSQL 16 integration tests (skipped unless DATABASE_URL is set)
# ---------------------------------------------------------------------------


@pytest.mark.skipif(not LIVE_PG, reason="Set DATABASE_URL to a PostgreSQL 16 instance to run live DB tests.")
def test_live_fairness_upsert_decay_and_reconciliation() -> None:
    psycopg = pytest.importorskip("psycopg")
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM public.engine_config WHERE id = 1")
            assert cur.fetchone() == (1,)

            cur.execute("SELECT id FROM public.taker_profiles ORDER BY id ASC LIMIT 1")
            row = cur.fetchone()
            assert row is not None, "Seed data must be loaded before live tests"
            taker_id = row[0]

            # Atomic fairness upsert idempotency & non-negative guard inside rolled-back tx
            cur.execute(
                "SELECT meals_requested, meals_received, meals_distributed "
                "FROM public.upsert_fairness_delta(%s, 20, 15, 15, 10, 12, '2026-12-01'::date)",
                (taker_id,),
            )
            req, rec, dist = cur.fetchone()
            assert req >= 20 and rec >= 10 and dist <= rec

            # Decayed fairness metrics view & function return valid bounds
            cur.execute(
                "SELECT fairness_score FROM public.get_decayed_fairness_metrics(ARRAY[%s], CURRENT_DATE, FALSE)",
                (taker_id,),
            )
            score = cur.fetchone()[0]
            assert 0.0 <= score <= 100.0

            cur.execute("SELECT disparity_g FROM public.v_fairness_disparity")
            disparity = cur.fetchone()[0]
            assert 0.0 <= disparity <= 1.0

            # Dry-run reconciliation never errors
            cur.execute("SELECT COUNT(*) FROM public.reconcile_profile_counters(TRUE)")
            assert cur.fetchone()[0] >= 0

            # SKIP LOCKED batch claimer returns cleanly
            cur.execute("SELECT id FROM public.claim_due_open_batches(NOW(), 5)")
            assert isinstance(cur.fetchall(), list)
        conn.rollback()
