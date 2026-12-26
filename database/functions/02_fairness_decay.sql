-- FAIR-FOOD Engine Functions (02): Exponentially decayed rolling fairness metrics
-- Owner: Person B (database/functions/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views -> seed.
-- Mirrors compute_decayed_fairness_scores() in backend/service/fairness.py with optional demand-share mode.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- get_decayed_fairness_metrics: rolling decayed share & fairness score per taker
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_decayed_fairness_metrics(
    p_taker_ids        INTEGER[] DEFAULT NULL,
    p_as_of_date       DATE      DEFAULT (NOW() AT TIME ZONE 'UTC')::DATE,
    p_use_demand_share BOOLEAN   DEFAULT FALSE
)
RETURNS TABLE (
    taker_id         INTEGER,
    decayed_received DOUBLE PRECISION,
    expected_share   DOUBLE PRECISION,
    actual_share     DOUBLE PRECISION,
    share_gap        DOUBLE PRECISION,
    fairness_score   DOUBLE PRECISION
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_as_of       DATE;
    v_window_days INTEGER;
    v_half_life   DOUBLE PRECISION;
    v_cutoff_date DATE;
BEGIN
    v_as_of := COALESCE(p_as_of_date, (NOW() AT TIME ZONE 'UTC')::DATE);

    SELECT
        GREATEST(1, COALESCE(ec.fairness_window_days, 14)),
        GREATEST(0.1::DOUBLE PRECISION, COALESCE(ec.fairness_decay_half_life_days, 7.0))
    INTO v_window_days, v_half_life
    FROM public.engine_config AS ec
    WHERE ec.id = 1;

    -- Safe fallback if singleton row is temporarily absent
    IF NOT FOUND THEN
        v_window_days := 14;
        v_half_life := 7.0;
    END IF;

    v_cutoff_date := v_as_of - (v_window_days - 1);

    RETURN QUERY
    WITH target_takers AS (
        SELECT
            tp.id,
            GREATEST(1, tp.typical_beneficiaries)::DOUBLE PRECISION AS beneficiaries
        FROM public.taker_profiles AS tp
        WHERE p_taker_ids IS NULL OR tp.id = ANY (p_taker_ids)
    ),
    decayed_ledger AS (
        SELECT
            fl.taker_id,
            SUM(
                fl.meals_received::DOUBLE PRECISION
                * POWER(
                    0.5::DOUBLE PRECISION,
                    GREATEST(0, (v_as_of - fl.period_date))::DOUBLE PRECISION / v_half_life
                )
            ) AS decayed_rec,
            SUM(
                fl.meals_requested::DOUBLE PRECISION
                * POWER(
                    0.5::DOUBLE PRECISION,
                    GREATEST(0, (v_as_of - fl.period_date))::DOUBLE PRECISION / v_half_life
                )
            ) AS decayed_req
        FROM public.fairness_ledger AS fl
        INNER JOIN target_takers AS tt ON tt.id = fl.taker_id
        WHERE fl.period_date BETWEEN v_cutoff_date AND v_as_of
        GROUP BY fl.taker_id
    ),
    combined AS (
        SELECT
            tt.id AS taker_id,
            tt.beneficiaries,
            COALESCE(dl.decayed_rec, 0.0) AS decayed_rec,
            COALESCE(dl.decayed_req, 0.0) AS decayed_req
        FROM target_takers AS tt
        LEFT JOIN decayed_ledger AS dl ON dl.taker_id = tt.id
    ),
    totals AS (
        SELECT
            COALESCE(SUM(c.decayed_rec), 0.0) AS total_decayed_rec,
            COALESCE(SUM(c.decayed_req), 0.0) AS total_decayed_req,
            COALESCE(SUM(c.beneficiaries), 0.0) AS total_beneficiaries
        FROM combined AS c
    ),
    shares AS (
        SELECT
            c.taker_id,
            c.decayed_rec,
            t.total_decayed_rec,
            CASE
                WHEN p_use_demand_share AND t.total_decayed_req > 0.0
                    THEN c.decayed_req / t.total_decayed_req
                WHEN t.total_beneficiaries > 0.0
                    THEN c.beneficiaries / t.total_beneficiaries
                ELSE 0.0
            END AS exp_share,
            CASE
                WHEN t.total_decayed_rec > 0.0
                    THEN c.decayed_rec / t.total_decayed_rec
                ELSE 0.0
            END AS act_share
        FROM combined AS c
        CROSS JOIN totals AS t
    )
    SELECT
        s.taker_id,
        ROUND(s.decayed_rec::NUMERIC, 3)::DOUBLE PRECISION AS decayed_received,
        ROUND(s.exp_share::NUMERIC, 4)::DOUBLE PRECISION AS expected_share,
        ROUND(s.act_share::NUMERIC, 4)::DOUBLE PRECISION AS actual_share,
        ROUND(
            CASE
                WHEN s.total_decayed_rec <= 0.0 THEN 0.0
                ELSE s.exp_share - s.act_share
            END::NUMERIC,
            4
        )::DOUBLE PRECISION AS share_gap,
        ROUND(
            CASE
                WHEN s.total_decayed_rec <= 0.0 THEN 50.0
                ELSE LEAST(
                    100.0,
                    GREATEST(0.0, 50.0 + 140.0 * (s.exp_share - s.act_share))
                )
            END::NUMERIC,
            2
        )::DOUBLE PRECISION AS fairness_score
    FROM shares AS s
    ORDER BY s.taker_id ASC;
END;
$$;

COMMENT ON FUNCTION public.get_decayed_fairness_metrics(INTEGER[], DATE, BOOLEAN) IS
    'Computes exponentially decayed rolling fairness metrics over engine_config.fairness_window_days using beneficiary share (default) or decayed demand share.';
