-- FAIR-FOOD Infrastructure (06): Production DBA Monitoring & Diagnostics Pack
-- Owner: Person A (database/infra/)
-- Read-only diagnostic views/queries for lock contention, bloat, slow queries,
-- index efficiency, cache hit ratio, and streaming replica lag.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- 1. Active lock waits & blocking PID hierarchy (detect inverted-lock stalls)
-- ---------------------------------------------------------------------------
SELECT
    blocked.pid                                     AS blocked_pid,
    blocked.usename                                 AS blocked_user,
    NOW() - blocked.query_start                     AS blocked_duration,
    blocking.pid                                    AS blocking_pid,
    blocking.usename                                AS blocking_user,
    NOW() - blocking.query_start                    AS blocking_duration,
    blocked.wait_event_type || ':' || blocked.wait_event AS wait_event,
    LEFT(blocked.query, 180)                        AS blocked_query,
    LEFT(blocking.query, 180)                       AS blocking_query
FROM pg_stat_activity blocked
JOIN LATERAL UNNEST(pg_blocking_pids(blocked.pid)) AS blocker_pid ON TRUE
JOIN pg_stat_activity blocking ON blocking.pid = blocker_pid
ORDER BY blocked_duration DESC;

-- ---------------------------------------------------------------------------
-- 2. Long-running queries & idle-in-transaction offenders (> 5 seconds)
-- ---------------------------------------------------------------------------
SELECT
    pid,
    usename,
    application_name,
    state,
    NOW() - xact_start                              AS xact_age,
    NOW() - query_start                             AS query_age,
    wait_event_type,
    LEFT(query, 200)                                AS query_preview
FROM pg_stat_activity
WHERE state <> 'idle'
  AND pid <> pg_backend_pid()
  AND NOW() - COALESCE(xact_start, query_start) > INTERVAL '5 seconds'
ORDER BY xact_age DESC NULLS LAST;

-- ---------------------------------------------------------------------------
-- 3. Top 15 slowest queries by total execution time (pg_stat_statements)
-- ---------------------------------------------------------------------------
SELECT
    calls,
    ROUND(total_exec_time::NUMERIC, 2)              AS total_ms,
    ROUND(mean_exec_time::NUMERIC, 2)               AS mean_ms,
    ROUND(max_exec_time::NUMERIC, 2)                AS max_ms,
    rows,
    ROUND(
        100.0 * shared_blks_hit / NULLIF(shared_blks_hit + shared_blks_read, 0),
        2
    )                                               AS hit_pct,
    LEFT(REGEXP_REPLACE(query, '\s+', ' ', 'g'), 180) AS query_preview
FROM pg_stat_statements
WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
ORDER BY total_exec_time DESC
LIMIT 15;

-- ---------------------------------------------------------------------------
-- 4. Table bloat proxy: dead tuples & autovacuum freshness on FAIR-FOOD tables
-- ---------------------------------------------------------------------------
SELECT
    relname                                         AS table_name,
    pg_size_pretty(pg_total_relation_size(relid))   AS total_size,
    n_live_tup,
    n_dead_tup,
    ROUND(
        100.0 * n_dead_tup / NULLIF(n_live_tup + n_dead_tup, 0),
        2
    )                                               AS dead_tuple_pct,
    last_autovacuum,
    last_autoanalyze,
    autovacuum_count
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_dead_tup DESC, pg_total_relation_size(relid) DESC;

-- ---------------------------------------------------------------------------
-- 5. Index utilization audit (spot unused indexes & high sequential scans)
-- ---------------------------------------------------------------------------
SELECT
    s.relname                                       AS table_name,
    s.indexrelname                                  AS index_name,
    pg_size_pretty(pg_relation_size(s.indexrelid))  AS index_size,
    s.idx_scan,
    s.idx_tup_read,
    s.idx_tup_fetch,
    t.seq_scan,
    t.idx_scan                                      AS table_total_idx_scan
FROM pg_stat_user_indexes s
JOIN pg_stat_user_tables t ON t.relid = s.relid
WHERE s.schemaname = 'public'
ORDER BY s.idx_scan ASC, pg_relation_size(s.indexrelid) DESC;

-- ---------------------------------------------------------------------------
-- 6. Buffer cache hit ratio (healthy OLTP target: >= 99.0%)
-- ---------------------------------------------------------------------------
SELECT
    datname,
    blks_hit,
    blks_read,
    ROUND(100.0 * blks_hit / NULLIF(blks_hit + blks_read, 0), 3) AS cache_hit_pct,
    deadlocks,
    temp_files,
    pg_size_pretty(temp_bytes)                      AS temp_bytes
FROM pg_stat_database
WHERE datname = current_database();

-- ---------------------------------------------------------------------------
-- 7. Connection pool breakdown by role and state
-- ---------------------------------------------------------------------------
SELECT
    usename,
    state,
    COUNT(*)                                        AS connections,
    MAX(NOW() - state_change)                       AS oldest_state_age
FROM pg_stat_activity
WHERE datname = current_database()
GROUP BY usename, state
ORDER BY connections DESC, usename;

-- ---------------------------------------------------------------------------
-- 8. Streaming replication lag check (run on primary for postgres-replica)
-- ---------------------------------------------------------------------------
SELECT
    application_name,
    client_addr,
    state,
    sync_state,
    pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), sent_lsn))   AS send_lag,
    pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn)) AS replay_lag,
    write_lag,
    flush_lag,
    replay_lag                                                        AS replay_delay
FROM pg_stat_replication
ORDER BY application_name;

-- ---------------------------------------------------------------------------
-- 9. PostGIS spatial index & geography backfill completeness check
-- ---------------------------------------------------------------------------
SELECT
    'provider_profiles' AS table_name,
    COUNT(*) FILTER (WHERE location IS NULL) AS missing_geo_points,
    COUNT(*) AS total_rows
FROM public.provider_profiles
UNION ALL
SELECT
    'taker_profiles',
    COUNT(*) FILTER (WHERE location IS NULL),
    COUNT(*)
FROM public.taker_profiles
UNION ALL
SELECT
    'food_batches',
    COUNT(*) FILTER (WHERE pickup_location IS NULL),
    COUNT(*)
FROM public.food_batches;
