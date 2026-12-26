-- FAIR-FOOD Engine Views (05): Counter drift reconciliation & quantity invariants
-- Owner: Person B (database/views/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views/01..05 -> seed.
-- Audits denormalized profile counters and food_batches conservation laws against ground-truth rows.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- v_profile_counter_drift: detects stored vs ground-truth counter mismatches
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_profile_counter_drift AS
WITH provider_truth AS (
    SELECT
        pp.id AS profile_id,
        pp.completed_donations AS stored_donations,
        COUNT(a.id) FILTER (WHERE a.status = 'collected')::INTEGER AS expected_donations,
        pp.total_meals_donated AS stored_meals_donated,
        COALESCE(
            SUM(COALESCE(a.collected_meals, a.allocated_meals)) FILTER (WHERE a.status = 'collected'),
            0
        )::INTEGER AS expected_meals_donated,
        pp.rating_count AS stored_rating_count,
        (
            SELECT COUNT(f.id)::INTEGER
            FROM public.feedback AS f
            INNER JOIN public.allocations AS fa ON fa.id = f.allocation_id
            INNER JOIN public.food_batches AS ffb ON ffb.id = fa.batch_id
            WHERE ffb.provider_id = pp.id
              AND f.target_role = 'provider'
              AND (
                  f.freshness_rating IS NOT NULL
                  OR f.quality_rating IS NOT NULL
                  OR f.packaging_rating IS NOT NULL
                  OR f.accuracy_rating IS NOT NULL
              )
        ) AS expected_rating_count
    FROM public.provider_profiles AS pp
    LEFT JOIN public.food_batches AS fb ON fb.provider_id = pp.id
    LEFT JOIN public.allocations AS a ON a.batch_id = fb.id
    GROUP BY pp.id, pp.completed_donations, pp.total_meals_donated, pp.rating_count
),
taker_truth AS (
    SELECT
        tp.id AS profile_id,
        tp.completed_pickups AS stored_pickups,
        COUNT(a.id) FILTER (WHERE a.status = 'collected')::INTEGER AS expected_pickups,
        tp.avoidable_failures AS stored_failures,
        COUNT(a.id) FILTER (
            WHERE a.status IN ('no_show', 'expired', 'declined')
              AND a.avoidable_taker_failure = TRUE
        )::INTEGER AS expected_failures
    FROM public.taker_profiles AS tp
    LEFT JOIN public.allocations AS a ON a.taker_id = tp.id
    GROUP BY tp.id, tp.completed_pickups, tp.avoidable_failures
),
unpivoted AS (
    SELECT 'provider'::TEXT AS profile_type, profile_id, 'completed_donations'::TEXT AS metric_name,
           stored_donations AS stored_value, expected_donations AS expected_value
    FROM provider_truth
    WHERE stored_donations <> expected_donations
    UNION ALL
    SELECT 'provider', profile_id, 'total_meals_donated',
           stored_meals_donated, expected_meals_donated
    FROM provider_truth
    WHERE stored_meals_donated <> expected_meals_donated
    UNION ALL
    SELECT 'provider', profile_id, 'rating_count',
           stored_rating_count, expected_rating_count
    FROM provider_truth
    WHERE stored_rating_count <> expected_rating_count
    UNION ALL
    SELECT 'taker', profile_id, 'completed_pickups',
           stored_pickups, expected_pickups
    FROM taker_truth
    WHERE stored_pickups <> expected_pickups
    UNION ALL
    SELECT 'taker', profile_id, 'avoidable_failures',
           stored_failures, expected_failures
    FROM taker_truth
    WHERE stored_failures <> expected_failures
)
SELECT
    profile_type,
    profile_id,
    metric_name,
    stored_value,
    expected_value,
    (expected_value - stored_value) AS delta
FROM unpivoted
ORDER BY profile_type ASC, profile_id ASC, metric_name ASC;

-- ---------------------------------------------------------------------------
-- v_batch_quantity_invariants: flags broken meal conservation per batch
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_batch_quantity_invariants AS
WITH active_alloc AS (
    SELECT
        a.batch_id,
        COALESCE(SUM(a.allocated_meals), 0)::INTEGER AS active_allocated_meals
    FROM public.allocations AS a
    WHERE a.status IN ('awaiting_confirmation', 'confirmed', 'collected')
    GROUP BY a.batch_id
)
SELECT
    fb.id AS batch_id,
    fb.status AS batch_status,
    fb.total_quantity,
    fb.remaining_quantity,
    (fb.total_quantity - fb.remaining_quantity) AS expected_allocated_meals,
    COALESCE(aa.active_allocated_meals, 0) AS actual_allocated_meals,
    (COALESCE(aa.active_allocated_meals, 0) - (fb.total_quantity - fb.remaining_quantity)) AS discrepancy_meals
FROM public.food_batches AS fb
LEFT JOIN active_alloc AS aa ON aa.batch_id = fb.id
WHERE COALESCE(aa.active_allocated_meals, 0) <> (fb.total_quantity - fb.remaining_quantity)
   OR fb.remaining_quantity < 0
   OR fb.remaining_quantity > fb.total_quantity
ORDER BY fb.id ASC;

-- ---------------------------------------------------------------------------
-- reconcile_profile_counters: dry-run audit or in-place counter repair
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reconcile_profile_counters(
    p_dry_run BOOLEAN DEFAULT TRUE
)
RETURNS TABLE (
    profile_type   TEXT,
    profile_id     INTEGER,
    metric_name    TEXT,
    stored_value   INTEGER,
    expected_value INTEGER,
    repaired       BOOLEAN
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_row RECORD;
    v_repaired_providers INTEGER[] := ARRAY[]::INTEGER[];
    v_repaired_takers    INTEGER[] := ARRAY[]::INTEGER[];
    v_pid INTEGER;
BEGIN
    FOR v_row IN
        SELECT
            d.profile_type,
            d.profile_id,
            d.metric_name,
            d.stored_value,
            d.expected_value
        FROM public.v_profile_counter_drift AS d
        ORDER BY d.profile_type ASC, d.profile_id ASC, d.metric_name ASC
    LOOP
        IF NOT COALESCE(p_dry_run, TRUE) THEN
            IF v_row.profile_type = 'provider' THEN
                IF v_row.metric_name = 'completed_donations' THEN
                    UPDATE public.provider_profiles
                    SET completed_donations = v_row.expected_value
                    WHERE id = v_row.profile_id;
                ELSIF v_row.metric_name = 'total_meals_donated' THEN
                    UPDATE public.provider_profiles
                    SET total_meals_donated = v_row.expected_value
                    WHERE id = v_row.profile_id;
                ELSIF v_row.metric_name = 'rating_count' THEN
                    UPDATE public.provider_profiles
                    SET rating_count = v_row.expected_value
                    WHERE id = v_row.profile_id;
                END IF;
                IF NOT (v_row.profile_id = ANY (v_repaired_providers)) THEN
                    v_repaired_providers := array_append(v_repaired_providers, v_row.profile_id);
                END IF;
            ELSIF v_row.profile_type = 'taker' THEN
                IF v_row.metric_name = 'completed_pickups' THEN
                    UPDATE public.taker_profiles
                    SET completed_pickups = v_row.expected_value
                    WHERE id = v_row.profile_id;
                ELSIF v_row.metric_name = 'avoidable_failures' THEN
                    UPDATE public.taker_profiles
                    SET avoidable_failures = v_row.expected_value
                    WHERE id = v_row.profile_id;
                END IF;
                IF NOT (v_row.profile_id = ANY (v_repaired_takers)) THEN
                    v_repaired_takers := array_append(v_repaired_takers, v_row.profile_id);
                END IF;
            END IF;
        END IF;

        RETURN QUERY SELECT
            v_row.profile_type,
            v_row.profile_id,
            v_row.metric_name,
            v_row.stored_value,
            v_row.expected_value,
            NOT COALESCE(p_dry_run, TRUE);
    END LOOP;

    -- Refresh Bayesian scores for any repaired profiles
    IF NOT COALESCE(p_dry_run, TRUE) THEN
        FOREACH v_pid IN ARRAY v_repaired_providers LOOP
            PERFORM public.recalculate_provider_quality_score(v_pid);
        END LOOP;
        FOREACH v_pid IN ARRAY v_repaired_takers LOOP
            PERFORM public.recalculate_taker_reliability_score(v_pid);
        END LOOP;
    END IF;
END;
$$;

COMMENT ON VIEW public.v_profile_counter_drift IS
    'Lists any drifted denormalized counter on provider_profiles or taker_profiles compared to allocations and feedback.';
COMMENT ON VIEW public.v_batch_quantity_invariants IS
    'Flags food_batches rows violating SUM(active allocated_meals) = total_quantity - remaining_quantity.';
COMMENT ON FUNCTION public.reconcile_profile_counters(BOOLEAN) IS
    'Reports drifted profile counters (p_dry_run = TRUE) or repairs them and recalculates Bayesian scores (p_dry_run = FALSE).';
