-- FAIR-FOOD Infrastructure (02): Least-Privilege PostgreSQL Roles & Grants
-- Owner: Person A (database/infra/)
-- Requires: schema/core/01..03 and schema/engine/01..05
--
-- NOTE: Roles are created as NOLOGIN templates with zero hardcoded secrets.
-- In each environment, provision login accounts securely via your secret manager:
--   ALTER ROLE fairfood_app WITH LOGIN PASSWORD '<from-secret-manager>';

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- 1. Idempotent role creation (no secrets in git)
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    role_name TEXT;
BEGIN
    FOREACH role_name IN ARRAY ARRAY[
        'fairfood_migrator',
        'fairfood_app',
        'fairfood_scheduler',
        'fairfood_analytics'
    ]
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
            EXECUTE format('CREATE ROLE %I NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE', role_name);
        END IF;
    END LOOP;
END
$$;

-- Tighten default schema/public privileges
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO fairfood_migrator;
GRANT USAGE ON SCHEMA public TO fairfood_app, fairfood_scheduler, fairfood_analytics;

-- Ensure all runtime roles can execute functions/triggers without altering them
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO fairfood_app, fairfood_scheduler;

-- ---------------------------------------------------------------------------
-- 2. fairfood_migrator — DDL & Alembic migrations only
-- ---------------------------------------------------------------------------

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO fairfood_migrator;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO fairfood_migrator;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO fairfood_migrator;

-- ---------------------------------------------------------------------------
-- 3. fairfood_app — FastAPI OLTP API (no DDL, no TRUNCATE, append-only logs)
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.users,
    public.provider_profiles,
    public.taker_profiles,
    public.refresh_tokens,
    public.food_batches,
    public.batch_requests,
    public.allocations,
    public.feedback,
    public.notifications
TO fairfood_app;

-- Configuration and ledgers are restricted from arbitrary deletion
GRANT SELECT, UPDATE ON TABLE public.engine_config TO fairfood_app;
GRANT SELECT, INSERT, UPDATE ON TABLE public.fairness_ledger TO fairfood_app;

-- Append-only audit & solver telemetry tables (never UPDATE or DELETE from app role)
GRANT SELECT, INSERT ON TABLE
    public.audit_logs,
    public.optimization_runs
TO fairfood_app;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fairfood_app;

-- ---------------------------------------------------------------------------
-- 4. fairfood_scheduler — Background window close, TTL expiry & rollover worker
-- ---------------------------------------------------------------------------

-- Read non-secret user columns for active/email checks (no password_hash access)
GRANT SELECT (id, email, full_name, role, is_active, created_at, updated_at)
    ON TABLE public.users TO fairfood_scheduler;

GRANT SELECT ON TABLE public.engine_config, public.provider_profiles TO fairfood_scheduler;

GRANT SELECT, UPDATE ON TABLE
    public.taker_profiles,
    public.food_batches,
    public.batch_requests,
    public.allocations
TO fairfood_scheduler;

GRANT SELECT, INSERT, UPDATE ON TABLE public.fairness_ledger TO fairfood_scheduler;
GRANT INSERT ON TABLE
    public.allocations,
    public.notifications,
    public.audit_logs,
    public.optimization_runs
TO fairfood_scheduler;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fairfood_scheduler;

-- ---------------------------------------------------------------------------
-- 5. fairfood_analytics — Read-only BI / replica role (PII & secret columns excluded)
-- ---------------------------------------------------------------------------

-- Explicitly grant only non-sensitive columns on users & allocations
-- (excludes users.password_hash, allocations.pickup_code, and refresh_tokens entirely)
GRANT SELECT (id, role, is_active, created_at, updated_at)
    ON TABLE public.users TO fairfood_analytics;

GRANT SELECT (
    id, batch_id, request_id, taker_id, allocated_meals, otp_failed_attempts,
    status, is_manual_override, priority_score, score_breakdown_json,
    distance_km, eta_minutes, confirm_expires_at, confirmed_at, collected_at,
    collected_meals, distributed_meals, avoidable_taker_failure, created_at, updated_at
) ON TABLE public.allocations TO fairfood_analytics;

GRANT SELECT ON TABLE
    public.provider_profiles,
    public.taker_profiles,
    public.food_batches,
    public.batch_requests,
    public.engine_config,
    public.fairness_ledger,
    public.feedback,
    public.optimization_runs,
    public.audit_logs
TO fairfood_analytics;

REVOKE ALL ON TABLE public.refresh_tokens FROM fairfood_analytics;
