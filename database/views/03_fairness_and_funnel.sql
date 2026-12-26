-- FAIR-FOOD Engine Views (03): Fairness disparity G and batch allocation funnel
-- Owner: Person B (database/views/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views/01..05 -> seed.
-- Computes Module 4.10 disparity G = 0.5 * SUM(|expected_share - actual_share|) and per-batch meal conversion.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- v_fairness_disparity: rolling system-wide fairness disparity summary
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_fairness_disparity AS
WITH cfg AS (
    SELECT
        COALESCE((SELECT ec.fairness_window_days FROM public.engine_config AS ec WHERE ec.id = 1), 14) AS window_days,
        COALESCE((SELECT ec.fairness_decay_half_life_days FROM public.engine_config AS ec WHERE ec.id = 1), 7.0) AS half_life_days
),
metrics AS (
    SELECT
        m.taker_id,
        m.decayed_received,
        m.expected_share,
        m.actual_share,
        m.share_gap,
        m.fairness_score
    FROM public.get_decayed_fairness_metrics(
        NULL,
        (NOW() AT TIME ZONE 'UTC')::DATE,
        FALSE
    ) AS m
)
SELECT
    (NOW() AT TIME ZONE 'UTC')::DATE                                                AS as_of_date,
    cfg.window_days,
    cfg.half_life_days,
    COUNT(m.taker_id)::INTEGER                                                      AS taker_count,
    ROUND(COALESCE(SUM(m.decayed_received), 0.0)::NUMERIC, 3)::DOUBLE PRECISION     AS total_decayed_received,
    ROUND(
        CASE
            WHEN COALESCE(SUM(m.decayed_received), 0.0) <= 0.0 THEN 0.0
            ELSE 0.5 * SUM(ABS(m.expected_share - m.actual_share))
        END::NUMERIC,
        4
    )::DOUBLE PRECISION                                                             AS disparity_g,
    ROUND(
        COALESCE(MAX(ABS(m.expected_share - m.actual_share)), 0.0)::NUMERIC,
        4
    )::DOUBLE PRECISION                                                             AS max_abs_share_gap,
    COUNT(*) FILTER (WHERE m.share_gap > 0.0)::INTEGER                              AS under_served_takers,
    COUNT(*) FILTER (WHERE m.share_gap < 0.0)::INTEGER                              AS over_served_takers,
    ROUND(COALESCE(AVG(m.fairness_score), 50.0)::NUMERIC, 2)::DOUBLE PRECISION      AS avg_fairness_score
FROM metrics AS m
CROSS JOIN cfg
GROUP BY cfg.window_days, cfg.half_life_days;

-- ---------------------------------------------------------------------------
-- v_batch_funnel: requested -> allocated -> confirmed -> collected -> distributed
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_batch_funnel AS
WITH req_agg AS (
    SELECT
        br.batch_id,
        COUNT(*)::INTEGER                                                           AS request_count,
        COALESCE(SUM(br.requested_meals), 0)::INTEGER                               AS total_requested_meals
    FROM public.batch_requests AS br
    GROUP BY br.batch_id
),
alloc_agg AS (
    SELECT
        a.batch_id,
        COUNT(*) FILTER (
            WHERE a.status IN ('awaiting_confirmation', 'confirmed', 'collected')
        )::INTEGER                                                                  AS active_allocation_count,
        COUNT(*) FILTER (WHERE a.status IN ('declined', 'expired', 'no_show'))::INTEGER AS failed_allocation_count,
        COALESCE(SUM(a.allocated_meals) FILTER (
            WHERE a.status IN ('awaiting_confirmation', 'confirmed', 'collected')
        ), 0)::INTEGER                                                              AS allocated_meals,
        COALESCE(SUM(a.allocated_meals) FILTER (
            WHERE a.status IN ('confirmed', 'collected')
        ), 0)::INTEGER                                                              AS confirmed_meals,
        COALESCE(SUM(COALESCE(a.collected_meals, a.allocated_meals)) FILTER (
            WHERE a.status = 'collected'
        ), 0)::INTEGER                                                              AS collected_meals,
        COALESCE(SUM(COALESCE(a.distributed_meals, 0)) FILTER (
            WHERE a.status = 'collected'
        ), 0)::INTEGER                                                              AS distributed_meals
    FROM public.allocations AS a
    GROUP BY a.batch_id
)
SELECT
    fb.id                                                                           AS batch_id,
    fb.provider_id,
    fb.status                                                                       AS batch_status,
    fb.dietary_type,
    fb.total_quantity,
    fb.remaining_quantity,
    GREATEST(0, fb.total_quantity - COALESCE(aa.allocated_meals, 0))                AS unallocated_meals,
    COALESCE(ra.request_count, 0)                                                   AS request_count,
    COALESCE(ra.total_requested_meals, 0)                                           AS total_requested_meals,
    COALESCE(aa.active_allocation_count, 0)                                         AS active_allocation_count,
    COALESCE(aa.failed_allocation_count, 0)                                         AS failed_allocation_count,
    COALESCE(aa.allocated_meals, 0)                                                 AS allocated_meals,
    COALESCE(aa.confirmed_meals, 0)                                                 AS confirmed_meals,
    COALESCE(aa.collected_meals, 0)                                                 AS collected_meals,
    COALESCE(aa.distributed_meals, 0)                                               AS distributed_meals,
    ROUND(
        CASE
            WHEN fb.total_quantity <= 0 THEN 0.0
            ELSE (COALESCE(aa.allocated_meals, 0)::NUMERIC / fb.total_quantity::NUMERIC) * 100.0
        END,
        2
    )::DOUBLE PRECISION                                                             AS fill_rate_pct,
    ROUND(
        CASE
            WHEN COALESCE(aa.allocated_meals, 0) <= 0 THEN 0.0
            ELSE (COALESCE(aa.collected_meals, 0)::NUMERIC / aa.allocated_meals::NUMERIC) * 100.0
        END,
        2
    )::DOUBLE PRECISION                                                             AS collection_rate_pct,
    fb.created_at,
    fb.pickup_end
FROM public.food_batches AS fb
LEFT JOIN req_agg AS ra ON ra.batch_id = fb.id
LEFT JOIN alloc_agg AS aa ON aa.batch_id = fb.id
ORDER BY fb.created_at DESC, fb.id DESC;

COMMENT ON VIEW public.v_fairness_disparity IS
    'System-wide rolling fairness disparity index G = 0.5 * SUM(|expected_share - actual_share|) over engine_config.fairness_window_days.';
COMMENT ON VIEW public.v_batch_funnel IS
    'Per-batch meal conversion funnel from posted quantity through requested, allocated, confirmed, collected, and distributed meals.';
