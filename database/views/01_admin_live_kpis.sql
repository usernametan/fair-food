-- FAIR-FOOD Engine Views (01): Admin live KPI dashboard summary
-- Owner: Person B (database/views/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views/01..05 -> seed.
-- Replaces unbounded full-table Python scans in admin live overview endpoints.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- v_admin_live_kpis: single-row operational snapshot for admin dashboard
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_admin_live_kpis AS
WITH batch_stats AS (
    SELECT
        COUNT(*)::INTEGER                                                           AS total_batches,
        COUNT(*) FILTER (WHERE status = 'open')::INTEGER                            AS open_batches,
        COUNT(*) FILTER (WHERE status = 'partially_allocated')::INTEGER             AS partially_allocated_batches,
        COUNT(*) FILTER (WHERE status = 'allocated')::INTEGER                       AS allocated_batches,
        COUNT(*) FILTER (WHERE status = 'completed')::INTEGER                       AS completed_batches,
        COUNT(*) FILTER (WHERE status = 'unallocated')::INTEGER                     AS unallocated_batches,
        COUNT(*) FILTER (WHERE status = 'expired')::INTEGER                         AS expired_batches,
        COUNT(*) FILTER (WHERE status = 'cancelled')::INTEGER                       AS cancelled_batches,
        COUNT(*) FILTER (
            WHERE status IN ('open', 'partially_allocated')
              AND auto_allocate_paused = TRUE
        )::INTEGER                                                                  AS paused_batches,
        COUNT(*) FILTER (
            WHERE status IN ('open', 'partially_allocated')
              AND safety_confirmed = TRUE
              AND auto_allocate_paused = FALSE
              AND remaining_quantity > 0
              AND request_window_ends_at <= NOW()
              AND pickup_end > NOW()
        )::INTEGER                                                                  AS due_for_allocation_batches,
        COALESCE(SUM(total_quantity), 0)::BIGINT                                    AS total_meals_posted,
        COALESCE(SUM(remaining_quantity) FILTER (
            WHERE status IN ('open', 'partially_allocated')
        ), 0)::BIGINT                                                               AS active_remaining_meals
    FROM public.food_batches
),
allocation_stats AS (
    SELECT
        COUNT(*)::INTEGER                                                           AS total_allocations,
        COUNT(*) FILTER (WHERE status = 'awaiting_confirmation')::INTEGER           AS awaiting_confirmation_count,
        COUNT(*) FILTER (WHERE status = 'confirmed')::INTEGER                       AS confirmed_count,
        COUNT(*) FILTER (WHERE status = 'collected')::INTEGER                       AS collected_count,
        COUNT(*) FILTER (WHERE status = 'declined')::INTEGER                        AS declined_count,
        COUNT(*) FILTER (WHERE status = 'expired')::INTEGER                         AS expired_allocations_count,
        COUNT(*) FILTER (WHERE status = 'no_show')::INTEGER                         AS no_show_count,
        COUNT(*) FILTER (WHERE is_manual_override = TRUE)::INTEGER                  AS manual_override_count,
        COALESCE(SUM(allocated_meals) FILTER (
            WHERE status IN ('awaiting_confirmation', 'confirmed', 'collected')
        ), 0)::BIGINT                                                               AS total_meals_allocated,
        COALESCE(SUM(COALESCE(collected_meals, allocated_meals)) FILTER (
            WHERE status = 'collected'
        ), 0)::BIGINT                                                               AS total_meals_collected,
        COALESCE(SUM(COALESCE(distributed_meals, 0)) FILTER (
            WHERE status = 'collected'
        ), 0)::BIGINT                                                               AS total_meals_distributed
    FROM public.allocations
),
request_stats AS (
    SELECT
        COUNT(*) FILTER (WHERE status = 'pending')::INTEGER                         AS pending_requests_count
    FROM public.batch_requests
),
profile_stats AS (
    SELECT
        (SELECT COUNT(*)::INTEGER FROM public.provider_profiles)                    AS total_providers,
        (SELECT COUNT(*)::INTEGER FROM public.taker_profiles)                       AS total_takers,
        (SELECT COUNT(*)::INTEGER FROM public.taker_profiles WHERE is_verified)     AS verified_takers
),
feedback_stats AS (
    SELECT
        COUNT(*) FILTER (WHERE issue_reported = TRUE)::INTEGER                      AS reported_issues_count
    FROM public.feedback
),
solver_stats AS (
    SELECT
        COUNT(*) FILTER (
            WHERE created_at >= NOW() - INTERVAL '24 hours'
        )::INTEGER                                                                  AS solver_runs_24h,
        ROUND(
            COALESCE(
                AVG(runtime_ms) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours'),
                0.0
            )::NUMERIC,
            2
        )::DOUBLE PRECISION                                                         AS avg_solver_runtime_ms_24h
    FROM public.optimization_runs
)
SELECT
    NOW()                                                                           AS snapshot_at,
    bs.total_batches,
    bs.open_batches,
    bs.partially_allocated_batches,
    bs.allocated_batches,
    bs.completed_batches,
    bs.unallocated_batches,
    bs.expired_batches,
    bs.cancelled_batches,
    bs.paused_batches,
    bs.due_for_allocation_batches,
    bs.total_meals_posted,
    bs.active_remaining_meals,
    al.total_allocations,
    al.awaiting_confirmation_count,
    al.confirmed_count,
    al.collected_count,
    al.declined_count,
    al.expired_allocations_count,
    al.no_show_count,
    al.manual_override_count,
    al.total_meals_allocated,
    al.total_meals_collected,
    al.total_meals_distributed,
    rs.pending_requests_count,
    ps.total_providers,
    ps.total_takers,
    ps.verified_takers,
    fs.reported_issues_count,
    ss.solver_runs_24h,
    ss.avg_solver_runtime_ms_24h
FROM batch_stats AS bs
CROSS JOIN allocation_stats AS al
CROSS JOIN request_stats AS rs
CROSS JOIN profile_stats AS ps
CROSS JOIN feedback_stats AS fs
CROSS JOIN solver_stats AS ss;

COMMENT ON VIEW public.v_admin_live_kpis IS
    'Single-row operational KPI snapshot aggregating batches, allocations, requests, profiles, reported issues, and 24h solver latency.';
