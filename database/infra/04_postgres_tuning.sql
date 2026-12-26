-- FAIR-FOOD Infrastructure (04): Per-Table Autovacuum, HOT Fillfactor, and Role Timeouts
-- Owner: Person A (database/infra/)
-- Requires: schema/core/01..03, schema/engine/01..05, and infra/02_roles_and_grants.sql
--
-- Safe to re-run (idempotent ALTER TABLE / ALTER ROLE statements).

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- 1. High-churn table tuning (prevent bloat & keep partial indexes hot)
-- ---------------------------------------------------------------------------

-- allocations transitions frequently: awaiting_confirmation -> confirmed -> collected/expired
ALTER TABLE public.allocations SET (
    fillfactor = 80,
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 50,
    autovacuum_analyze_scale_factor = 0.02,
    autovacuum_analyze_threshold = 50,
    autovacuum_vacuum_cost_limit = 1000
);

-- food_batches updates remaining_quantity and status on every reservation/rollover
ALTER TABLE public.food_batches SET (
    fillfactor = 85,
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 50,
    autovacuum_analyze_scale_factor = 0.02,
    autovacuum_analyze_threshold = 50
);

-- batch_requests flips pending -> allocated/not_selected at each 10-minute window close
ALTER TABLE public.batch_requests SET (
    fillfactor = 85,
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 50,
    autovacuum_analyze_scale_factor = 0.02,
    autovacuum_analyze_threshold = 50
);

-- fairness_ledger receives frequent ON CONFLICT DO UPDATE increments per active day
ALTER TABLE public.fairness_ledger SET (
    fillfactor = 80,
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 25,
    autovacuum_analyze_scale_factor = 0.02
);

-- notifications are marked is_read=TRUE frequently
ALTER TABLE public.notifications SET (
    fillfactor = 85,
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_vacuum_threshold = 50,
    autovacuum_analyze_scale_factor = 0.02
);

-- Append-only telemetry tables benefit from more frequent auto-analyze for fresh plans
ALTER TABLE public.audit_logs SET (
    autovacuum_analyze_scale_factor = 0.02,
    autovacuum_vacuum_scale_factor = 0.10
);

ALTER TABLE public.optimization_runs SET (
    autovacuum_analyze_scale_factor = 0.02,
    autovacuum_vacuum_scale_factor = 0.10
);

-- ---------------------------------------------------------------------------
-- 2. Role-scoped safety timeouts (protect connection pool from runaway queries)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fairfood_app') THEN
        ALTER ROLE fairfood_app SET statement_timeout = '10s';
        ALTER ROLE fairfood_app SET lock_timeout = '3s';
        ALTER ROLE fairfood_app SET idle_in_transaction_session_timeout = '15s';
        ALTER ROLE fairfood_app SET timezone = 'UTC';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fairfood_scheduler') THEN
        ALTER ROLE fairfood_scheduler SET statement_timeout = '30s';
        ALTER ROLE fairfood_scheduler SET lock_timeout = '5s';
        ALTER ROLE fairfood_scheduler SET idle_in_transaction_session_timeout = '30s';
        ALTER ROLE fairfood_scheduler SET timezone = 'UTC';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fairfood_analytics') THEN
        ALTER ROLE fairfood_analytics SET statement_timeout = '60s';
        ALTER ROLE fairfood_analytics SET lock_timeout = '5s';
        ALTER ROLE fairfood_analytics SET idle_in_transaction_session_timeout = '60s';
        ALTER ROLE fairfood_analytics SET default_transaction_read_only = on;
        ALTER ROLE fairfood_analytics SET timezone = 'UTC';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fairfood_migrator') THEN
        ALTER ROLE fairfood_migrator SET statement_timeout = '5min';
        ALTER ROLE fairfood_migrator SET lock_timeout = '10s';
        ALTER ROLE fairfood_migrator SET timezone = 'UTC';
    END IF;
END
$$;
