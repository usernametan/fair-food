-- FAIR-FOOD Operations & Maintenance (01): Partitioning, retention, slow-query audit, EXPLAIN templates
-- Owner: Person B (database/ops/)
-- Designed for PostgreSQL 16 + PostGIS production maintenance windows.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- 1. Monthly range partition helper (for partitioned audit_logs / optimization_runs)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.ensure_monthly_partition(
    p_parent_table TEXT,
    p_month_start  DATE
)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    v_parent_oid   OID;
    v_relkind      CHAR;
    v_start        DATE;
    v_end          DATE;
    v_part_name    TEXT;
    v_full_name    TEXT;
BEGIN
    IF p_parent_table NOT IN ('audit_logs', 'optimization_runs') THEN
        RAISE EXCEPTION 'ensure_monthly_partition: unsupported parent table (%)', p_parent_table
            USING ERRCODE = '22023';
    END IF;

    v_start := date_trunc('month', COALESCE(p_month_start, (NOW() AT TIME ZONE 'UTC')::DATE))::DATE;
    v_end := (v_start + INTERVAL '1 month')::DATE;
    v_part_name := format('%s_%s', p_parent_table, to_char(v_start, 'YYYY_MM'));
    v_full_name := format('public.%I', v_part_name);

    SELECT c.oid, c.relkind
    INTO v_parent_oid, v_relkind
    FROM pg_class AS c
    INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = p_parent_table;

    IF v_parent_oid IS NULL THEN
        RAISE EXCEPTION 'ensure_monthly_partition: table public.% does not exist', p_parent_table
            USING ERRCODE = '42P01';
    END IF;

    -- Skip cleanly if table has not yet been converted to declarative partitioning (relkind = 'p')
    IF v_relkind <> 'p' THEN
        RETURN format('SKIPPED: public.%I is not partitioned (relkind=%s)', p_parent_table, v_relkind);
    END IF;

    IF to_regclass(v_full_name) IS NOT NULL THEN
        RETURN format('EXISTS: %s', v_full_name);
    END IF;

    EXECUTE format(
        'CREATE TABLE %s PARTITION OF public.%I FOR VALUES FROM (%L) TO (%L)',
        v_full_name,
        p_parent_table,
        v_start,
        v_end
    );

    RETURN format('CREATED: %s [%s, %s)', v_full_name, v_start, v_end);
END;
$$;

COMMENT ON FUNCTION public.ensure_monthly_partition(TEXT, DATE) IS
    'Idempotently creates monthly RANGE partitions for partitioned audit_logs or optimization_runs tables.';

-- ---------------------------------------------------------------------------
-- 2. Read-notification retention helper (dry-run by default)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prune_read_notifications(
    p_older_than_days INTEGER DEFAULT 90,
    p_dry_run         BOOLEAN DEFAULT TRUE
)
RETURNS BIGINT
LANGUAGE plpgsql
AS $$
DECLARE
    v_cutoff TIMESTAMPTZ;
    v_count  BIGINT;
BEGIN
    IF p_older_than_days IS NULL OR p_older_than_days < 7 THEN
        RAISE EXCEPTION 'prune_read_notifications: retention must be >= 7 days (got %)', p_older_than_days
            USING ERRCODE = '22023';
    END IF;

    v_cutoff := NOW() - make_interval(days => p_older_than_days);

    IF COALESCE(p_dry_run, TRUE) THEN
        SELECT COUNT(*)::BIGINT
        INTO v_count
        FROM public.notifications AS n
        WHERE n.is_read = TRUE
          AND n.created_at < v_cutoff;
    ELSE
        DELETE FROM public.notifications AS n
        WHERE n.is_read = TRUE
          AND n.created_at < v_cutoff;
        GET DIAGNOSTICS v_count = ROW_COUNT;
    END IF;

    RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.prune_read_notifications(INTEGER, BOOLEAN) IS
    'Counts (p_dry_run = TRUE) or deletes read notifications older than p_older_than_days (minimum 7 days).';

-- ---------------------------------------------------------------------------
-- 3. Slow-query & autovacuum health audit queries (run manually as DBA)
-- ---------------------------------------------------------------------------

/*
-- Top 15 slowest normalized statements (requires shared_preload_libraries = 'pg_stat_statements')
SELECT
    queryid,
    calls,
    ROUND(total_exec_time::NUMERIC, 2) AS total_ms,
    ROUND(mean_exec_time::NUMERIC, 2)  AS mean_ms,
    ROUND(max_exec_time::NUMERIC, 2)   AS max_ms,
    rows,
    LEFT(query, 120)                   AS query_preview
FROM pg_stat_statements
WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
ORDER BY mean_exec_time DESC
LIMIT 15;

-- Dead tuple ratio & last vacuum/analyze timestamps for engine tables
SELECT
    relname                                                                 AS table_name,
    n_live_tup,
    n_dead_tup,
    ROUND(
        100.0 * n_dead_tup / NULLIF(n_live_tup + n_dead_tup, 0),
        2
    )                                                                       AS dead_pct,
    last_autovacuum,
    last_autoanalyze
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_dead_tup DESC;

-- Unused or low-scan indexes (review before dropping)
SELECT
    relname      AS table_name,
    indexrelname AS index_name,
    idx_scan,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
  AND idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;
*/

-- ---------------------------------------------------------------------------
-- 4. EXPLAIN (ANALYZE, BUFFERS) templates for hot engine paths
-- ---------------------------------------------------------------------------

/*
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM public.claim_due_open_batches(NOW(), 25);

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM public.get_decayed_fairness_metrics(NULL, CURRENT_DATE, FALSE);

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, created_at
FROM public.notifications
WHERE user_id = 1 AND is_read = FALSE
ORDER BY created_at DESC
LIMIT 20;

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM public.v_solver_benchmark_summary;

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM public.v_profile_counter_drift;
*/
