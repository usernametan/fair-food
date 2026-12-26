-- FAIR-FOOD Infrastructure (05): Post-Deploy Schema & Security Verification Gate
-- Owner: Person A (database/infra/)
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/infra/05_verify_schema.sql
--
-- Raises a clear EXCEPTION if any required extension, table, constraint, index,
-- trigger, RLS flag, or least-privilege role safeguard is missing.

SET TIME ZONE 'UTC';

DO $$
DECLARE
    v_missing TEXT[];
    v_count   INTEGER;
BEGIN
    -- 1. Required PostgreSQL extensions
    SELECT ARRAY_AGG(ext)
    INTO v_missing
    FROM UNNEST(ARRAY['postgis', 'pgcrypto', 'pg_stat_statements']) AS ext
    WHERE NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = ext);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: missing extensions: %', v_missing;
    END IF;

    -- 2. All 13 required tables in schema public
    SELECT ARRAY_AGG(tbl)
    INTO v_missing
    FROM UNNEST(ARRAY[
        'users',
        'provider_profiles',
        'taker_profiles',
        'refresh_tokens',
        'food_batches',
        'batch_requests',
        'allocations',
        'engine_config',
        'fairness_ledger',
        'feedback',
        'audit_logs',
        'notifications',
        'optimization_runs'
    ]) AS tbl
    WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = tbl AND table_type = 'BASE TABLE'
    );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: missing tables: %', v_missing;
    END IF;

    -- 3. Critical CHECK constraints & UNIQUE constraints
    SELECT ARRAY_AGG(cname)
    INTO v_missing
    FROM UNNEST(ARRAY[
        'uq_users_email',
        'ck_users_email_lowercase',
        'ck_users_role',
        'ck_provider_quality_score',
        'ck_taker_max_capacity',
        'ck_food_batches_remaining_qty',
        'ck_food_batches_pickup_after_prep',
        'uq_batch_request_taker',
        'ck_allocations_allocated_meals',
        'ck_allocations_collected_meals',
        'ck_allocations_distributed_meals',
        'ck_engine_config_singleton',
        'uq_fairness_taker_period',
        'uq_feedback_author',
        'ck_feedback_target_role',
        'ck_optimization_runs_strategy_consistency'
    ]) AS cname
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_namespace n ON n.oid = c.connamespace
        WHERE n.nspname = 'public' AND c.conname = cname
    );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: missing constraints: %', v_missing;
    END IF;

    -- 4. Critical partial unique, composite, PostGIS GIST, and GIN indexes
    SELECT ARRAY_AGG(idx)
    INTO v_missing
    FROM UNNEST(ARRAY[
        'uq_active_allocation_per_batch_taker',
        'idx_provider_profiles_location_gist',
        'idx_taker_profiles_location_gist',
        'idx_food_batches_pickup_location_gist',
        'idx_taker_profiles_accepted_categories_gin',
        'idx_batches_due_open',
        'idx_batches_open_live',
        'idx_allocations_expiring',
        'idx_refresh_tokens_active_user'
    ]) AS idx
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = idx
    );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: missing indexes: %', v_missing;
    END IF;

    -- 5. Row-Level Security enabled on all 5 tenant-isolated tables
    SELECT ARRAY_AGG(tbl)
    INTO v_missing
    FROM UNNEST(ARRAY[
        'provider_profiles',
        'taker_profiles',
        'food_batches',
        'batch_requests',
        'allocations'
    ]) AS tbl
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = tbl AND c.relrowsecurity = TRUE
    );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: RLS disabled on tables: %', v_missing;
    END IF;

    -- 6. Guardrail: providers must NEVER have a policy on batch_requests
    SELECT COUNT(*)
    INTO v_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'batch_requests'
      AND (qual ILIKE '%provider%' OR with_check ILIKE '%provider%');

    IF v_count > 0 THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: unexpected provider policy on batch_requests';
    END IF;

    -- 7. Least-privilege roles exist and analytics cannot read password_hash or pickup_code
    SELECT ARRAY_AGG(r)
    INTO v_missing
    FROM UNNEST(ARRAY[
        'fairfood_migrator',
        'fairfood_app',
        'fairfood_scheduler',
        'fairfood_analytics'
    ]) AS r
    WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: missing roles: %', v_missing;
    END IF;

    IF has_column_privilege('fairfood_analytics', 'public.users', 'password_hash', 'SELECT') THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: fairfood_analytics can SELECT users.password_hash';
    END IF;

    IF has_column_privilege('fairfood_analytics', 'public.allocations', 'pickup_code', 'SELECT') THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: fairfood_analytics can SELECT allocations.pickup_code';
    END IF;

    IF has_table_privilege('fairfood_analytics', 'public.refresh_tokens', 'SELECT') THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: fairfood_analytics can SELECT refresh_tokens';
    END IF;

    -- 8. Confirm geography sync & updated_at triggers are attached
    SELECT COUNT(*)
    INTO v_count
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND NOT t.tgisinternal
      AND (t.tgname LIKE 'trg_%_set_updated_at' OR t.tgname LIKE 'trg_%_sync_%location');

    IF v_count < 9 THEN
        RAISE EXCEPTION 'FAIR-FOOD verify FAILED: expected >= 9 triggers, found %', v_count;
    END IF;

    RAISE NOTICE 'FAIR-FOOD verification PASSED: extensions, 13 tables, constraints, indexes, RLS, roles, and % triggers OK.', v_count;
END
$$;
