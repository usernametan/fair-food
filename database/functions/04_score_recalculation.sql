-- FAIR-FOOD Engine Functions (04): Bayesian quality & reliability score recalculation
-- Owner: Person B (database/functions/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views -> seed.
-- Mirrors recalculate_provider_quality_score() and recalculate_taker_reliability_score()
-- in backend/service/fairness.py (prior = 75.0, prior strength = 3.0).

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- recalculate_provider_quality_score: Bayesian smoothed provider rating (0..100)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.recalculate_provider_quality_score(
    p_provider_id INTEGER
)
RETURNS DOUBLE PRECISION
LANGUAGE plpgsql
AS $$
DECLARE
    c_prior_score    CONSTANT DOUBLE PRECISION := 75.0;
    c_prior_strength CONSTANT DOUBLE PRECISION := 3.0;
    v_count          INTEGER;
    v_sum_scores     DOUBLE PRECISION;
    v_smoothed       DOUBLE PRECISION;
BEGIN
    IF p_provider_id IS NULL OR p_provider_id <= 0 THEN
        RAISE EXCEPTION 'recalculate_provider_quality_score: invalid provider_id (%)', p_provider_id
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
    FROM public.provider_profiles AS pp
    WHERE pp.id = p_provider_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'recalculate_provider_quality_score: provider_profile % not found', p_provider_id
            USING ERRCODE = 'P0002';
    END IF;

    WITH entry_scores AS (
        SELECT
            (
                (
                    COALESCE(f.freshness_rating, 0)
                    + COALESCE(f.quality_rating, 0)
                    + COALESCE(f.packaging_rating, 0)
                    + COALESCE(f.accuracy_rating, 0)
                )::DOUBLE PRECISION
                / NULLIF(
                    (CASE WHEN f.freshness_rating IS NOT NULL THEN 1 ELSE 0 END)
                    + (CASE WHEN f.quality_rating IS NOT NULL THEN 1 ELSE 0 END)
                    + (CASE WHEN f.packaging_rating IS NOT NULL THEN 1 ELSE 0 END)
                    + (CASE WHEN f.accuracy_rating IS NOT NULL THEN 1 ELSE 0 END),
                    0
                )::DOUBLE PRECISION
            ) / 5.0 * 100.0 AS pct_score
        FROM public.feedback AS f
        INNER JOIN public.allocations AS a ON a.id = f.allocation_id
        INNER JOIN public.food_batches AS fb ON fb.id = a.batch_id
        WHERE fb.provider_id = p_provider_id
          AND f.target_role = 'provider'
    )
    SELECT
        COUNT(es.pct_score)::INTEGER,
        COALESCE(SUM(es.pct_score), 0.0)
    INTO v_count, v_sum_scores
    FROM entry_scores AS es
    WHERE es.pct_score IS NOT NULL;

    IF v_count = 0 THEN
        v_smoothed := c_prior_score;
    ELSE
        v_smoothed := (c_prior_strength * c_prior_score + v_sum_scores)
            / (c_prior_strength + v_count::DOUBLE PRECISION);
    END IF;

    v_smoothed := ROUND(LEAST(100.0, GREATEST(0.0, v_smoothed))::NUMERIC, 2)::DOUBLE PRECISION;

    UPDATE public.provider_profiles
    SET
        rating_count  = v_count,
        quality_score = v_smoothed
    WHERE id = p_provider_id;

    RETURN v_smoothed;
END;
$$;

-- ---------------------------------------------------------------------------
-- recalculate_taker_reliability_score: Bayesian smoothed taker reliability (0..100)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.recalculate_taker_reliability_score(
    p_taker_id INTEGER
)
RETURNS DOUBLE PRECISION
LANGUAGE plpgsql
AS $$
DECLARE
    c_prior_score    CONSTANT DOUBLE PRECISION := 75.0;
    c_prior_strength CONSTANT DOUBLE PRECISION := 3.0;
    v_completed      INTEGER;
    v_avoidable      INTEGER;
    v_fb_count       INTEGER;
    v_fb_sum         DOUBLE PRECISION;
    v_total_weight   DOUBLE PRECISION;
    v_total_points   DOUBLE PRECISION;
    v_smoothed       DOUBLE PRECISION;
BEGIN
    IF p_taker_id IS NULL OR p_taker_id <= 0 THEN
        RAISE EXCEPTION 'recalculate_taker_reliability_score: invalid taker_id (%)', p_taker_id
            USING ERRCODE = '22023';
    END IF;

    SELECT
        GREATEST(0, tp.completed_pickups),
        GREATEST(0, tp.avoidable_failures)
    INTO v_completed, v_avoidable
    FROM public.taker_profiles AS tp
    WHERE tp.id = p_taker_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'recalculate_taker_reliability_score: taker_profile % not found', p_taker_id
            USING ERRCODE = 'P0002';
    END IF;

    WITH entry_scores AS (
        SELECT
            GREATEST(
                0.0,
                (
                    (
                        COALESCE(f.punctuality_rating, 0)
                        + COALESCE(f.communication_rating, 0)
                    )::DOUBLE PRECISION
                    / NULLIF(
                        (CASE WHEN f.punctuality_rating IS NOT NULL THEN 1 ELSE 0 END)
                        + (CASE WHEN f.communication_rating IS NOT NULL THEN 1 ELSE 0 END),
                        0
                    )::DOUBLE PRECISION
                ) / 5.0 * 100.0
                - CASE WHEN f.quantity_matched IS FALSE THEN 10.0 ELSE 0.0 END
            ) AS pct_score
        FROM public.feedback AS f
        INNER JOIN public.allocations AS a ON a.id = f.allocation_id
        WHERE a.taker_id = p_taker_id
          AND f.target_role = 'taker'
          AND (f.punctuality_rating IS NOT NULL OR f.communication_rating IS NOT NULL)
    )
    SELECT
        COUNT(es.pct_score)::INTEGER,
        COALESCE(SUM(es.pct_score), 0.0)
    INTO v_fb_count, v_fb_sum
    FROM entry_scores AS es;

    v_total_weight := (v_completed + v_avoidable + v_fb_count)::DOUBLE PRECISION;

    IF v_total_weight <= 0.0 THEN
        v_smoothed := c_prior_score;
    ELSE
        v_total_points := (v_completed::DOUBLE PRECISION * 100.0) + v_fb_sum;
        v_smoothed := (c_prior_strength * c_prior_score + v_total_points)
            / (c_prior_strength + v_total_weight);
    END IF;

    v_smoothed := ROUND(LEAST(100.0, GREATEST(0.0, v_smoothed))::NUMERIC, 2)::DOUBLE PRECISION;

    UPDATE public.taker_profiles
    SET reliability_score = v_smoothed
    WHERE id = p_taker_id;

    RETURN v_smoothed;
END;
$$;

COMMENT ON FUNCTION public.recalculate_provider_quality_score(INTEGER) IS
    'Recomputes provider_profiles.quality_score and rating_count using Bayesian smoothing (prior 75.0, strength 3.0).';
COMMENT ON FUNCTION public.recalculate_taker_reliability_score(INTEGER) IS
    'Recomputes taker_profiles.reliability_score using Bayesian smoothing with -10 penalty when quantity_matched = FALSE.';
