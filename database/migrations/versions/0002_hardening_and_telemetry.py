"""Harden v1 schema with checks, updated_at, JSONB, indexes, refresh_tokens, and optimization_runs.

Revision ID: 0002_hardening_and_telemetry
Revises: 0001_baseline_schema
Create Date: 2026-12-26 21:01:00+00:00
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0002_hardening_and_telemetry"
down_revision: str | None = "0001_baseline_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UPDATED_AT_TABLES = (
    "users",
    "provider_profiles",
    "taker_profiles",
    "food_batches",
    "batch_requests",
    "allocations",
)


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    # 1. Shared updated_at trigger function (PostgreSQL)
    if is_pg:
        op.execute(
            """
            CREATE OR REPLACE FUNCTION public.set_updated_at()
            RETURNS TRIGGER
            LANGUAGE plpgsql
            AS $$
            BEGIN
                NEW.updated_at := NOW();
                RETURN NEW;
            END;
            $$;
            """
        )

    # 2. Add updated_at columns + triggers on mutable core tables
    for table_name in UPDATED_AT_TABLES:
        op.add_column(
            table_name,
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )
        if is_pg:
            op.execute(
                f"DROP TRIGGER IF EXISTS trg_{table_name}_set_updated_at ON public.{table_name};"
            )
            op.execute(
                f"""
                CREATE TRIGGER trg_{table_name}_set_updated_at
                    BEFORE UPDATE ON public.{table_name}
                    FOR EACH ROW
                    EXECUTE FUNCTION public.set_updated_at();
                """
            )

    # 3. Upgrade JSON columns to JSONB on PostgreSQL for containment/GIN indexing
    if is_pg:
        op.execute(
            "ALTER TABLE public.taker_profiles "
            "ALTER COLUMN accepted_categories TYPE JSONB USING accepted_categories::jsonb;"
        )
        op.execute(
            "ALTER TABLE public.allocations "
            "ALTER COLUMN score_breakdown_json TYPE JSONB USING score_breakdown_json::jsonb;"
        )
        op.execute(
            "ALTER TABLE public.audit_logs "
            "ALTER COLUMN details_json TYPE JSONB USING details_json::jsonb;"
        )

    # 4. New table: refresh_tokens (JWT jti revocation store)
    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("jti", sa.String(64), nullable=False),
        sa.Column("token_hash", sa.String(128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("jti", name="uq_refresh_tokens_jti"),
        sa.CheckConstraint("expires_at > created_at", name="ck_refresh_tokens_expiry"),
        sa.CheckConstraint(
            "revoked_at IS NULL OR revoked_at >= created_at",
            name="ck_refresh_tokens_revoked_after_created",
        ),
    )

    # 5. New table: optimization_runs (aligned verbatim with database/schema/engine/05_optimization_runs.sql)
    json_type = postgresql.JSONB() if is_pg else sa.JSON()
    op.create_table(
        "optimization_runs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("batch_id", sa.Integer(), nullable=False),
        sa.Column("trigger_reason", sa.String(32), nullable=False),
        sa.Column("solver_status", sa.String(32), nullable=False),
        sa.Column("strategy_chosen", sa.String(16), nullable=False),
        sa.Column("eligible_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("selected_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "total_allocated_meals", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column("single_objective", sa.Numeric(14, 4), nullable=True),
        sa.Column("multi_objective", sa.Numeric(14, 4), nullable=True),
        sa.Column("runtime_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "config_snapshot_json",
            json_type,
            nullable=False,
            server_default=sa.text("'{}'::jsonb") if is_pg else sa.text("'{}'"),
        ),
        sa.Column(
            "input_snapshot_json",
            json_type,
            nullable=False,
            server_default=sa.text("'{}'::jsonb") if is_pg else sa.text("'{}'"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["batch_id"], ["food_batches.id"], ondelete="CASCADE"),
        sa.CheckConstraint(
            "trigger_reason IN ('window_close', 'rollover', 'force_allocate', 'manual_replay')",
            name="ck_optimization_runs_trigger_reason",
        ),
        sa.CheckConstraint(
            "solver_status IN ('OPTIMAL', 'FEASIBLE', 'INFEASIBLE', 'SKIPPED')",
            name="ck_optimization_runs_solver_status",
        ),
        sa.CheckConstraint(
            "strategy_chosen IN ('single', 'split', 'none')",
            name="ck_optimization_runs_strategy_chosen",
        ),
        sa.CheckConstraint(
            "eligible_count >= 0", name="ck_optimization_runs_eligible_nn"
        ),
        sa.CheckConstraint(
            "selected_count >= 0", name="ck_optimization_runs_selected_nn"
        ),
        sa.CheckConstraint(
            "total_allocated_meals >= 0", name="ck_optimization_runs_allocated_nn"
        ),
        sa.CheckConstraint("runtime_ms >= 0", name="ck_optimization_runs_runtime_nn"),
        sa.CheckConstraint(
            "selected_count <= eligible_count",
            name="ck_optimization_runs_selected_lte_eligible",
        ),
        sa.CheckConstraint(
            "(strategy_chosen = 'none' AND selected_count = 0 AND total_allocated_meals = 0) "
            "OR (strategy_chosen = 'single' AND selected_count = 1) "
            "OR (strategy_chosen = 'split' AND selected_count >= 2)",
            name="ck_optimization_runs_strategy_consistency",
        ),
    )

    # 6. Core & engine CHECK constraints (PostgreSQL ALTER TABLE ... ADD CONSTRAINT)
    if is_pg:
        checks = [
            ("users", "ck_users_email_lowercase", "email = LOWER(BTRIM(email)) AND email <> ''"),
            ("users", "ck_users_role", "role IN ('provider', 'taker', 'admin')"),
            (
                "provider_profiles",
                "ck_provider_type",
                "provider_type IN ('restaurant', 'hotel', 'canteen', 'caterer')",
            ),
            (
                "provider_profiles",
                "ck_provider_quality_score",
                "quality_score BETWEEN 0.0 AND 100.0",
            ),
            ("provider_profiles", "ck_provider_latitude", "latitude BETWEEN -90.0 AND 90.0"),
            (
                "provider_profiles",
                "ck_provider_longitude",
                "longitude BETWEEN -180.0 AND 180.0",
            ),
            (
                "taker_profiles",
                "ck_taker_type",
                "taker_type IN ('ngo', 'community_kitchen', 'shelter')",
            ),
            ("taker_profiles", "ck_taker_service_radius", "service_radius_km > 0.0"),
            ("taker_profiles", "ck_taker_max_capacity", "max_capacity_meals > 0"),
            (
                "taker_profiles",
                "ck_taker_reliability_score",
                "reliability_score BETWEEN 0.0 AND 100.0",
            ),
            ("food_batches", "ck_food_batches_total_qty", "total_quantity > 0"),
            (
                "food_batches",
                "ck_food_batches_remaining_qty",
                "remaining_quantity >= 0 AND remaining_quantity <= total_quantity",
            ),
            ("food_batches", "ck_food_batches_pickup_after_prep", "pickup_end > prepared_at"),
            (
                "food_batches",
                "ck_food_batches_dietary_type",
                "dietary_type IN ('veg', 'non_veg', 'mixed')",
            ),
            ("batch_requests", "ck_batch_requests_requested_meals", "requested_meals > 0"),
            ("allocations", "ck_allocations_allocated_meals", "allocated_meals > 0"),
            ("allocations", "ck_allocations_otp_failed_attempts", "otp_failed_attempts >= 0"),
            (
                "allocations",
                "ck_allocations_collected_meals",
                "collected_meals IS NULL OR (collected_meals >= 0 AND collected_meals <= allocated_meals)",
            ),
            (
                "allocations",
                "ck_allocations_distributed_meals",
                "distributed_meals IS NULL OR (collected_meals IS NOT NULL AND distributed_meals >= 0 AND distributed_meals <= collected_meals)",
            ),
            ("engine_config", "ck_engine_config_singleton", "id = 1"),
            ("feedback", "ck_feedback_target_role", "target_role IN ('provider', 'taker')"),
        ]
        for table, name, expr in checks:
            op.create_check_constraint(name, table, expr)

    # 7. Partial unique index preventing duplicate active allocations per (batch, taker)
    op.create_index(
        "uq_active_allocation_per_batch_taker",
        "allocations",
        ["batch_id", "taker_id"],
        unique=True,
        postgresql_where=sa.text(
            "status IN ('awaiting_confirmation', 'confirmed', 'collected')"
        ),
        sqlite_where=sa.text(
            "status IN ('awaiting_confirmation', 'confirmed', 'collected')"
        ),
    )

    # 8. Hot-path composite, partial, and GIN indexes
    op.create_index(
        "idx_refresh_tokens_active_user",
        "refresh_tokens",
        ["user_id", "expires_at"],
        postgresql_where=sa.text("revoked_at IS NULL"),
        sqlite_where=sa.text("revoked_at IS NULL"),
    )
    op.create_index(
        "idx_batches_due_open",
        "food_batches",
        ["request_window_ends_at"],
        postgresql_where=sa.text("status = 'open' AND auto_allocate_paused = FALSE"),
        sqlite_where=sa.text("status = 'open' AND auto_allocate_paused = 0"),
    )
    op.create_index(
        "idx_requests_batch_status_created",
        "batch_requests",
        ["batch_id", "status", "created_at", "id"],
    )
    op.create_index(
        "idx_allocations_batch_status",
        "allocations",
        ["batch_id", "status", "created_at"],
    )
    op.create_index(
        "idx_allocations_taker_status_created",
        "allocations",
        ["taker_id", "status", "created_at"],
    )
    op.create_index(
        "idx_allocations_expiring",
        "allocations",
        ["confirm_expires_at"],
        postgresql_where=sa.text(
            "status = 'awaiting_confirmation' AND confirm_expires_at IS NOT NULL"
        ),
        sqlite_where=sa.text(
            "status = 'awaiting_confirmation' AND confirm_expires_at IS NOT NULL"
        ),
    )
    op.create_index(
        "idx_optimization_runs_batch_created",
        "optimization_runs",
        ["batch_id", "created_at"],
    )
    if is_pg:
        op.execute(
            "CREATE INDEX IF NOT EXISTS idx_taker_profiles_accepted_categories_gin "
            "ON public.taker_profiles USING GIN (accepted_categories);"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS idx_audit_logs_created_desc "
            "ON public.audit_logs (created_at DESC, id DESC);"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created "
            "ON public.notifications (user_id, created_at DESC) WHERE is_read = FALSE;"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS idx_feedback_reported_issues "
            "ON public.feedback (created_at DESC, allocation_id) WHERE issue_reported = TRUE;"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS idx_optimization_runs_input_gin "
            "ON public.optimization_runs USING GIN (input_snapshot_json);"
        )


def downgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    if is_pg:
        for idx in (
            "idx_optimization_runs_input_gin",
            "idx_feedback_reported_issues",
            "idx_notifications_user_unread_created",
            "idx_audit_logs_created_desc",
            "idx_taker_profiles_accepted_categories_gin",
        ):
            op.execute(f"DROP INDEX IF EXISTS public.{idx};")

    op.drop_index("idx_optimization_runs_batch_created", table_name="optimization_runs")
    op.drop_index("idx_allocations_expiring", table_name="allocations")
    op.drop_index("idx_allocations_taker_status_created", table_name="allocations")
    op.drop_index("idx_allocations_batch_status", table_name="allocations")
    op.drop_index("idx_requests_batch_status_created", table_name="batch_requests")
    op.drop_index("idx_batches_due_open", table_name="food_batches")
    op.drop_index("idx_refresh_tokens_active_user", table_name="refresh_tokens")
    op.drop_index("uq_active_allocation_per_batch_taker", table_name="allocations")

    if is_pg:
        for table, name in (
            ("feedback", "ck_feedback_target_role"),
            ("engine_config", "ck_engine_config_singleton"),
            ("allocations", "ck_allocations_distributed_meals"),
            ("allocations", "ck_allocations_collected_meals"),
            ("allocations", "ck_allocations_otp_failed_attempts"),
            ("allocations", "ck_allocations_allocated_meals"),
            ("batch_requests", "ck_batch_requests_requested_meals"),
            ("food_batches", "ck_food_batches_dietary_type"),
            ("food_batches", "ck_food_batches_pickup_after_prep"),
            ("food_batches", "ck_food_batches_remaining_qty"),
            ("food_batches", "ck_food_batches_total_qty"),
            ("taker_profiles", "ck_taker_reliability_score"),
            ("taker_profiles", "ck_taker_max_capacity"),
            ("taker_profiles", "ck_taker_service_radius"),
            ("taker_profiles", "ck_taker_type"),
            ("provider_profiles", "ck_provider_longitude"),
            ("provider_profiles", "ck_provider_latitude"),
            ("provider_profiles", "ck_provider_quality_score"),
            ("provider_profiles", "ck_provider_type"),
            ("users", "ck_users_role"),
            ("users", "ck_users_email_lowercase"),
        ):
            op.drop_constraint(name, table, type_="check")

    op.drop_table("optimization_runs")
    op.drop_table("refresh_tokens")

    if is_pg:
        op.execute(
            "ALTER TABLE public.audit_logs "
            "ALTER COLUMN details_json TYPE JSON USING details_json::json;"
        )
        op.execute(
            "ALTER TABLE public.allocations "
            "ALTER COLUMN score_breakdown_json TYPE JSON USING score_breakdown_json::json;"
        )
        op.execute(
            "ALTER TABLE public.taker_profiles "
            "ALTER COLUMN accepted_categories TYPE JSON USING accepted_categories::json;"
        )

    for table_name in reversed(UPDATED_AT_TABLES):
        if is_pg:
            op.execute(
                f"DROP TRIGGER IF EXISTS trg_{table_name}_set_updated_at ON public.{table_name};"
            )
        op.drop_column(table_name, "updated_at")

    if is_pg:
        op.execute("DROP FUNCTION IF EXISTS public.set_updated_at();")
