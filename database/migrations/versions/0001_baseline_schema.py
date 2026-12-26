"""Baseline v1 schema matching backend/models/entities.py (11 core tables).

Revision ID: 0001_baseline_schema
Revises: None
Create Date: 2026-12-26 20:54:00+00:00
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "0001_baseline_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. users
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(255), nullable=False),
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    # 2. provider_profiles
    op.create_table(
        "provider_profiles",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("organization_name", sa.String(255), nullable=False),
        sa.Column(
            "provider_type", sa.String(32), nullable=False, server_default="restaurant"
        ),
        sa.Column("contact_phone", sa.String(50), nullable=False, server_default=""),
        sa.Column("address", sa.String(500), nullable=False, server_default=""),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("quality_score", sa.Float(), nullable=False, server_default="75.0"),
        sa.Column("rating_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "completed_donations", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column(
            "total_meals_donated", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id", name="uq_provider_profiles_user_id"),
    )

    # 3. taker_profiles
    op.create_table(
        "taker_profiles",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("organization_name", sa.String(255), nullable=False),
        sa.Column("taker_type", sa.String(32), nullable=False, server_default="ngo"),
        sa.Column("contact_phone", sa.String(50), nullable=False, server_default=""),
        sa.Column("address", sa.String(500), nullable=False, server_default=""),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column(
            "service_radius_km", sa.Float(), nullable=False, server_default="20.0"
        ),
        sa.Column(
            "typical_beneficiaries", sa.Integer(), nullable=False, server_default="50"
        ),
        sa.Column(
            "max_capacity_meals", sa.Integer(), nullable=False, server_default="100"
        ),
        sa.Column("accepted_categories", sa.JSON(), nullable=False),
        sa.Column("accepts_veg", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "accepts_non_veg", sa.Boolean(), nullable=False, server_default=sa.true()
        ),
        sa.Column(
            "reliability_score", sa.Float(), nullable=False, server_default="75.0"
        ),
        sa.Column("completed_pickups", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "avoidable_failures", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id", name="uq_taker_profiles_user_id"),
    )

    # 4. food_batches
    op.create_table(
        "food_batches",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("provider_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column(
            "category", sa.String(100), nullable=False, server_default="cooked_meals"
        ),
        sa.Column("dietary_type", sa.String(32), nullable=False),
        sa.Column("total_quantity", sa.Integer(), nullable=False),
        sa.Column("remaining_quantity", sa.Integer(), nullable=False),
        sa.Column("prepared_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("pickup_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("request_window_ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("pickup_address", sa.String(500), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("handling_notes", sa.Text(), nullable=True),
        sa.Column("photo_url", sa.String(500), nullable=True),
        sa.Column(
            "safety_confirmed", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column(
            "auto_allocate_paused",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column("status", sa.String(32), nullable=False, server_default="open"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["provider_id"], ["provider_profiles.id"], ondelete="CASCADE"
        ),
    )
    op.create_index("ix_food_batches_provider_id", "food_batches", ["provider_id"])
    op.create_index(
        "ix_food_batches_request_window_ends_at",
        "food_batches",
        ["request_window_ends_at"],
    )
    op.create_index("ix_food_batches_status", "food_batches", ["status"])

    # 5. batch_requests
    op.create_table(
        "batch_requests",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("batch_id", sa.Integer(), nullable=False),
        sa.Column("taker_id", sa.Integer(), nullable=False),
        sa.Column("requested_meals", sa.Integer(), nullable=False),
        sa.Column("urgency_level", sa.String(32), nullable=False, server_default="soon"),
        sa.Column("needed_by", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(32), nullable=False, server_default="pending"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["batch_id"], ["food_batches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["taker_id"], ["taker_profiles.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("batch_id", "taker_id", name="uq_batch_request_taker"),
    )
    op.create_index("ix_batch_requests_batch_id", "batch_requests", ["batch_id"])
    op.create_index("ix_batch_requests_taker_id", "batch_requests", ["taker_id"])

    # 6. allocations
    op.create_table(
        "allocations",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("batch_id", sa.Integer(), nullable=False),
        sa.Column("request_id", sa.Integer(), nullable=True),
        sa.Column("taker_id", sa.Integer(), nullable=False),
        sa.Column("allocated_meals", sa.Integer(), nullable=False),
        sa.Column("pickup_code", sa.String(8), nullable=False),
        sa.Column(
            "otp_failed_attempts", sa.Integer(), nullable=False, server_default="0"
        ),
        sa.Column(
            "status",
            sa.String(32),
            nullable=False,
            server_default="awaiting_confirmation",
        ),
        sa.Column(
            "is_manual_override", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column("priority_score", sa.Float(), nullable=True),
        sa.Column("score_breakdown_json", sa.JSON(), nullable=True),
        sa.Column("distance_km", sa.Float(), nullable=True),
        sa.Column("eta_minutes", sa.Float(), nullable=True),
        sa.Column("confirm_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("collected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("collected_meals", sa.Integer(), nullable=True),
        sa.Column("distributed_meals", sa.Integer(), nullable=True),
        sa.Column("failure_reason", sa.Text(), nullable=True),
        sa.Column(
            "avoidable_taker_failure",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["batch_id"], ["food_batches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["request_id"], ["batch_requests.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(["taker_id"], ["taker_profiles.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_allocations_batch_id", "allocations", ["batch_id"])
    op.create_index("ix_allocations_taker_id", "allocations", ["taker_id"])
    op.create_index("ix_allocations_status", "allocations", ["status"])
    op.create_index(
        "ix_allocations_confirm_expires_at", "allocations", ["confirm_expires_at"]
    )

    # 7. engine_config
    op.create_table(
        "engine_config",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "request_window_minutes", sa.Integer(), nullable=False, server_default="10"
        ),
        sa.Column(
            "confirmation_ttl_minutes", sa.Integer(), nullable=False, server_default="5"
        ),
        sa.Column(
            "handover_buffer_minutes", sa.Integer(), nullable=False, server_default="10"
        ),
        sa.Column("weight_urgency", sa.Float(), nullable=False, server_default="0.25"),
        sa.Column("weight_demand", sa.Float(), nullable=False, server_default="0.20"),
        sa.Column("weight_fairness", sa.Float(), nullable=False, server_default="0.20"),
        sa.Column("weight_travel", sa.Float(), nullable=False, server_default="0.15"),
        sa.Column("weight_quality", sa.Float(), nullable=False, server_default="0.10"),
        sa.Column(
            "weight_reliability", sa.Float(), nullable=False, server_default="0.10"
        ),
        sa.Column("split_penalty_k", sa.Float(), nullable=False, server_default="12.0"),
        sa.Column(
            "logistics_weight_mu", sa.Float(), nullable=False, server_default="0.5"
        ),
        sa.Column(
            "min_pickup_base_meals", sa.Integer(), nullable=False, server_default="10"
        ),
        sa.Column(
            "fairness_window_days", sa.Integer(), nullable=False, server_default="14"
        ),
        sa.Column(
            "fairness_decay_half_life_days",
            sa.Float(),
            nullable=False,
            server_default="7.0",
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    # 8. audit_logs
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column(
            "actor_email", sa.String(255), nullable=False, server_default="system"
        ),
        sa.Column("action", sa.String(120), nullable=False),
        sa.Column("target_type", sa.String(80), nullable=False),
        sa.Column("target_id", sa.Integer(), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("details_json", sa.JSON(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])

    # 9. feedback
    op.create_table(
        "feedback",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("allocation_id", sa.Integer(), nullable=False),
        sa.Column("author_id", sa.Integer(), nullable=False),
        sa.Column("target_role", sa.String(32), nullable=False),
        sa.Column("freshness_rating", sa.Integer(), nullable=True),
        sa.Column("quality_rating", sa.Integer(), nullable=True),
        sa.Column("packaging_rating", sa.Integer(), nullable=True),
        sa.Column("accuracy_rating", sa.Integer(), nullable=True),
        sa.Column("punctuality_rating", sa.Integer(), nullable=True),
        sa.Column("communication_rating", sa.Integer(), nullable=True),
        sa.Column("quantity_matched", sa.Boolean(), nullable=True),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column(
            "issue_reported", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["allocation_id"], ["allocations.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("allocation_id", "author_id", name="uq_feedback_author"),
    )
    op.create_index("ix_feedback_allocation_id", "feedback", ["allocation_id"])

    # 10. fairness_ledger
    op.create_table(
        "fairness_ledger",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("taker_id", sa.Integer(), nullable=False),
        sa.Column("period_date", sa.Date(), nullable=False),
        sa.Column("meals_requested", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("meals_offered", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("meals_confirmed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("meals_received", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("meals_distributed", sa.Integer(), nullable=False, server_default="0"),
        sa.ForeignKeyConstraint(["taker_id"], ["taker_profiles.id"], ondelete="CASCADE"),
        sa.UniqueConstraint(
            "taker_id", "period_date", name="uq_fairness_taker_period"
        ),
    )
    op.create_index("ix_fairness_ledger_taker_id", "fairness_ledger", ["taker_id"])
    op.create_index("ix_fairness_ledger_period_date", "fairness_ledger", ["period_date"])

    # 11. notifications
    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("type", sa.String(64), nullable=False, server_default="info"),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])


def downgrade() -> None:
    op.drop_table("notifications")
    op.drop_table("fairness_ledger")
    op.drop_table("feedback")
    op.drop_table("audit_logs")
    op.drop_table("engine_config")
    op.drop_table("allocations")
    op.drop_table("batch_requests")
    op.drop_table("food_batches")
    op.drop_table("taker_profiles")
    op.drop_table("provider_profiles")
    op.drop_table("users")
