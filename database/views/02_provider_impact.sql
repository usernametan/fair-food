-- FAIR-FOOD Engine Views (02): Provider impact & rating report
-- Owner: Person B (database/views/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views/01..05 -> seed.
-- Per-provider analytics powering impact dashboards and CSR donation summaries.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- v_provider_impact_report: donations, meal flow, ratings, and completion rate
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_provider_impact_report AS
WITH batch_agg AS (
    SELECT
        fb.provider_id,
        COUNT(*)::INTEGER                                                           AS total_batches_posted,
        COUNT(*) FILTER (WHERE fb.status = 'completed')::INTEGER                    AS completed_batches,
        COUNT(*) FILTER (WHERE fb.status = 'expired')::INTEGER                      AS expired_batches,
        COUNT(*) FILTER (WHERE fb.status = 'cancelled')::INTEGER                    AS cancelled_batches,
        COALESCE(SUM(fb.total_quantity), 0)::BIGINT                                 AS total_meals_posted,
        MAX(fb.created_at)                                                          AS last_batch_posted_at
    FROM public.food_batches AS fb
    GROUP BY fb.provider_id
),
allocation_agg AS (
    SELECT
        fb.provider_id,
        COUNT(a.id) FILTER (WHERE a.status = 'collected')::INTEGER                  AS collected_allocations,
        COUNT(a.id) FILTER (WHERE a.status = 'no_show')::INTEGER                    AS no_show_allocations,
        COALESCE(SUM(a.allocated_meals) FILTER (
            WHERE a.status IN ('awaiting_confirmation', 'confirmed', 'collected')
        ), 0)::BIGINT                                                               AS total_meals_allocated,
        COALESCE(SUM(COALESCE(a.collected_meals, a.allocated_meals)) FILTER (
            WHERE a.status = 'collected'
        ), 0)::BIGINT                                                               AS total_meals_collected,
        COALESCE(SUM(COALESCE(a.distributed_meals, 0)) FILTER (
            WHERE a.status = 'collected'
        ), 0)::BIGINT                                                               AS total_meals_distributed
    FROM public.allocations AS a
    INNER JOIN public.food_batches AS fb ON fb.id = a.batch_id
    GROUP BY fb.provider_id
),
feedback_agg AS (
    SELECT
        fb.provider_id,
        COUNT(f.id)::INTEGER                                                        AS feedback_entries,
        COUNT(f.id) FILTER (WHERE f.issue_reported = TRUE)::INTEGER                 AS reported_issues,
        ROUND(AVG(f.freshness_rating)::NUMERIC, 2)::DOUBLE PRECISION                AS avg_freshness_rating,
        ROUND(AVG(f.quality_rating)::NUMERIC, 2)::DOUBLE PRECISION                  AS avg_quality_rating,
        ROUND(AVG(f.packaging_rating)::NUMERIC, 2)::DOUBLE PRECISION                AS avg_packaging_rating,
        ROUND(AVG(f.accuracy_rating)::NUMERIC, 2)::DOUBLE PRECISION                 AS avg_accuracy_rating
    FROM public.feedback AS f
    INNER JOIN public.allocations AS a ON a.id = f.allocation_id
    INNER JOIN public.food_batches AS fb ON fb.id = a.batch_id
    WHERE f.target_role = 'provider'
    GROUP BY fb.provider_id
)
SELECT
    pp.id                                                                           AS provider_id,
    pp.user_id,
    pp.organization_name,
    pp.provider_type,
    pp.quality_score,
    pp.rating_count                                                                 AS stored_rating_count,
    pp.completed_donations                                                          AS stored_completed_donations,
    pp.total_meals_donated                                                          AS stored_total_meals_donated,
    COALESCE(ba.total_batches_posted, 0)                                            AS total_batches_posted,
    COALESCE(ba.completed_batches, 0)                                               AS completed_batches,
    COALESCE(ba.expired_batches, 0)                                                 AS expired_batches,
    COALESCE(ba.cancelled_batches, 0)                                               AS cancelled_batches,
    COALESCE(ba.total_meals_posted, 0)::BIGINT                                      AS total_meals_posted,
    COALESCE(aa.collected_allocations, 0)                                           AS collected_allocations,
    COALESCE(aa.no_show_allocations, 0)                                             AS no_show_allocations,
    COALESCE(aa.total_meals_allocated, 0)::BIGINT                                   AS total_meals_allocated,
    COALESCE(aa.total_meals_collected, 0)::BIGINT                                   AS total_meals_collected,
    COALESCE(aa.total_meals_distributed, 0)::BIGINT                                 AS total_meals_distributed,
    COALESCE(fa.feedback_entries, 0)                                                AS feedback_entries,
    COALESCE(fa.reported_issues, 0)                                                 AS reported_issues,
    fa.avg_freshness_rating,
    fa.avg_quality_rating,
    fa.avg_packaging_rating,
    fa.avg_accuracy_rating,
    ROUND(
        CASE
            WHEN COALESCE(ba.total_batches_posted, 0) = 0 THEN 0.0
            ELSE (ba.completed_batches::NUMERIC / ba.total_batches_posted::NUMERIC) * 100.0
        END,
        2
    )::DOUBLE PRECISION                                                             AS completion_rate_pct,
    ba.last_batch_posted_at
FROM public.provider_profiles AS pp
LEFT JOIN batch_agg AS ba ON ba.provider_id = pp.id
LEFT JOIN allocation_agg AS aa ON aa.provider_id = pp.id
LEFT JOIN feedback_agg AS fa ON fa.provider_id = pp.id
ORDER BY COALESCE(aa.total_meals_collected, 0) DESC, pp.id ASC;

COMMENT ON VIEW public.v_provider_impact_report IS
    'Per-provider donation volume, collected/distributed meals, average star ratings, issue count, and completion rate.';
