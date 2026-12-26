-- FAIR-FOOD Engine Views (04): CP-SAT solver benchmark summaries
-- Owner: Person B (database/views/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views/01..05 -> seed.
-- Powers Module 4.10 benchmarking: single vs split rate, objective lift, and latency percentiles.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- v_solver_benchmark_summary: aggregate CP-SAT metrics by trigger/strategy/status
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_solver_benchmark_summary AS
WITH total_runs AS (
    SELECT COUNT(*)::NUMERIC AS grand_total
    FROM public.optimization_runs
)
SELECT
    r.trigger_reason,
    r.strategy_chosen,
    r.solver_status,
    COUNT(*)::INTEGER                                                               AS run_count,
    ROUND(
        CASE
            WHEN tr.grand_total <= 0 THEN 0.0
            ELSE (COUNT(*)::NUMERIC / tr.grand_total) * 100.0
        END,
        2
    )::DOUBLE PRECISION                                                             AS pct_of_all_runs,
    COALESCE(SUM(r.total_allocated_meals), 0)::BIGINT                               AS total_meals_allocated,
    ROUND(AVG(r.total_allocated_meals)::NUMERIC, 2)::DOUBLE PRECISION               AS avg_meals_allocated,
    ROUND(AVG(r.eligible_count)::NUMERIC, 2)::DOUBLE PRECISION                      AS avg_eligible_takers,
    ROUND(AVG(r.selected_count)::NUMERIC, 2)::DOUBLE PRECISION                      AS avg_selected_takers,
    ROUND(AVG(r.runtime_ms)::NUMERIC, 2)::DOUBLE PRECISION                          AS avg_runtime_ms,
    ROUND(
        PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY r.runtime_ms)::NUMERIC,
        2
    )::DOUBLE PRECISION                                                             AS p50_runtime_ms,
    ROUND(
        PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY r.runtime_ms)::NUMERIC,
        2
    )::DOUBLE PRECISION                                                             AS p95_runtime_ms,
    MAX(r.runtime_ms)::INTEGER                                                      AS max_runtime_ms,
    ROUND(AVG(r.single_objective)::NUMERIC, 4)::DOUBLE PRECISION                    AS avg_single_objective,
    ROUND(AVG(r.multi_objective)::NUMERIC, 4)::DOUBLE PRECISION                     AS avg_multi_objective,
    ROUND(
        AVG(
            CASE
                WHEN r.single_objective IS NOT NULL AND r.multi_objective IS NOT NULL
                    THEN r.multi_objective - r.single_objective
                ELSE NULL
            END
        )::NUMERIC,
        4
    )::DOUBLE PRECISION                                                             AS avg_split_objective_lift,
    MIN(r.created_at)                                                               AS first_run_at,
    MAX(r.created_at)                                                               AS last_run_at
FROM public.optimization_runs AS r
CROSS JOIN total_runs AS tr
GROUP BY r.trigger_reason, r.strategy_chosen, r.solver_status, tr.grand_total
ORDER BY r.trigger_reason ASC, r.strategy_chosen ASC, r.solver_status ASC;

-- ---------------------------------------------------------------------------
-- v_solver_daily_trends: daily single vs split mix and latency time series
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_solver_daily_trends AS
SELECT
    (r.created_at AT TIME ZONE 'UTC')::DATE                                         AS run_date,
    COUNT(*)::INTEGER                                                               AS total_runs,
    COUNT(*) FILTER (WHERE r.strategy_chosen = 'single')::INTEGER                   AS single_runs,
    COUNT(*) FILTER (WHERE r.strategy_chosen = 'split')::INTEGER                    AS split_runs,
    COUNT(*) FILTER (WHERE r.strategy_chosen = 'none')::INTEGER                     AS none_runs,
    ROUND(
        CASE
            WHEN COUNT(*) = 0 THEN 0.0
            ELSE (COUNT(*) FILTER (WHERE r.strategy_chosen = 'split')::NUMERIC / COUNT(*)::NUMERIC) * 100.0
        END,
        2
    )::DOUBLE PRECISION                                                             AS split_rate_pct,
    ROUND(AVG(r.runtime_ms)::NUMERIC, 2)::DOUBLE PRECISION                          AS avg_runtime_ms,
    ROUND(
        PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY r.runtime_ms)::NUMERIC,
        2
    )::DOUBLE PRECISION                                                             AS p95_runtime_ms,
    COALESCE(SUM(r.total_allocated_meals), 0)::BIGINT                               AS total_meals_allocated
FROM public.optimization_runs AS r
GROUP BY (r.created_at AT TIME ZONE 'UTC')::DATE
ORDER BY run_date DESC;

COMMENT ON VIEW public.v_solver_benchmark_summary IS
    'Aggregates optimization_runs by trigger_reason, strategy_chosen, and solver_status with p50/p95 runtime_ms and split objective lift.';
COMMENT ON VIEW public.v_solver_daily_trends IS
    'Daily UTC time series of CP-SAT single vs split strategy mix, latency percentiles, and allocated meals.';
