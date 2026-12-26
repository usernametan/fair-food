-- FAIR-FOOD Engine Functions (01): Atomic fairness_ledger upserts
-- Owner: Person B (database/functions/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views -> seed.
-- Replaces the SELECT-then-INSERT race condition in backend/service/fairness.py.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- upsert_fairness_delta: atomic single-taker daily counter upsert
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.upsert_fairness_delta(
    p_taker_id          INTEGER,
    p_meals_requested   INTEGER DEFAULT 0,
    p_meals_offered     INTEGER DEFAULT 0,
    p_meals_confirmed   INTEGER DEFAULT 0,
    p_meals_received    INTEGER DEFAULT 0,
    p_meals_distributed INTEGER DEFAULT 0,
    p_period_date       DATE    DEFAULT (NOW() AT TIME ZONE 'UTC')::DATE
)
RETURNS public.fairness_ledger
LANGUAGE plpgsql
AS $$
DECLARE
    v_row             public.fairness_ledger;
    v_init_received   INTEGER;
    v_init_dist       INTEGER;
BEGIN
    IF p_taker_id IS NULL OR p_taker_id <= 0 THEN
        RAISE EXCEPTION 'upsert_fairness_delta: invalid taker_id (%)', p_taker_id
            USING ERRCODE = '22023';
    END IF;

    v_init_received := GREATEST(0, COALESCE(p_meals_received, 0));
    v_init_dist := LEAST(v_init_received, GREATEST(0, COALESCE(p_meals_distributed, 0)));

    INSERT INTO public.fairness_ledger (
        taker_id,
        period_date,
        meals_requested,
        meals_offered,
        meals_confirmed,
        meals_received,
        meals_distributed
    )
    VALUES (
        p_taker_id,
        COALESCE(p_period_date, (NOW() AT TIME ZONE 'UTC')::DATE),
        GREATEST(0, COALESCE(p_meals_requested, 0)),
        GREATEST(0, COALESCE(p_meals_offered, 0)),
        GREATEST(0, COALESCE(p_meals_confirmed, 0)),
        v_init_received,
        v_init_dist
    )
    ON CONFLICT (taker_id, period_date) DO UPDATE
    SET
        meals_requested = GREATEST(
            0,
            public.fairness_ledger.meals_requested + COALESCE(p_meals_requested, 0)
        ),
        meals_offered = GREATEST(
            0,
            public.fairness_ledger.meals_offered + COALESCE(p_meals_offered, 0)
        ),
        meals_confirmed = GREATEST(
            0,
            public.fairness_ledger.meals_confirmed + COALESCE(p_meals_confirmed, 0)
        ),
        meals_received = GREATEST(
            0,
            public.fairness_ledger.meals_received + COALESCE(p_meals_received, 0)
        ),
        meals_distributed = LEAST(
            GREATEST(0, public.fairness_ledger.meals_received + COALESCE(p_meals_received, 0)),
            GREATEST(0, public.fairness_ledger.meals_distributed + COALESCE(p_meals_distributed, 0))
        )
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

-- ---------------------------------------------------------------------------
-- record_fairness_batch_deltas: deadlock-safe multi-taker delta apply
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_fairness_batch_deltas(
    p_taker_ids         INTEGER[],
    p_meals_requested   INTEGER[],
    p_meals_offered     INTEGER[],
    p_meals_confirmed   INTEGER[],
    p_meals_received    INTEGER[],
    p_meals_distributed INTEGER[],
    p_period_date       DATE DEFAULT (NOW() AT TIME ZONE 'UTC')::DATE
)
RETURNS SETOF public.fairness_ledger
LANGUAGE plpgsql
AS $$
DECLARE
    v_n   INTEGER;
    v_rec RECORD;
BEGIN
    v_n := COALESCE(array_length(p_taker_ids, 1), 0);
    IF v_n = 0 THEN
        RETURN;
    END IF;

    IF COALESCE(array_length(p_meals_requested, 1), 0) <> v_n
       OR COALESCE(array_length(p_meals_offered, 1), 0) <> v_n
       OR COALESCE(array_length(p_meals_confirmed, 1), 0) <> v_n
       OR COALESCE(array_length(p_meals_received, 1), 0) <> v_n
       OR COALESCE(array_length(p_meals_distributed, 1), 0) <> v_n THEN
        RAISE EXCEPTION 'record_fairness_batch_deltas: input arrays must have identical length'
            USING ERRCODE = '22023';
    END IF;

    -- Apply in ascending taker_id order to prevent row-lock deadlocks across concurrent batches
    FOR v_rec IN
        SELECT
            u.taker_id,
            u.meals_requested,
            u.meals_offered,
            u.meals_confirmed,
            u.meals_received,
            u.meals_distributed
        FROM unnest(
            p_taker_ids,
            p_meals_requested,
            p_meals_offered,
            p_meals_confirmed,
            p_meals_received,
            p_meals_distributed
        ) AS u(
            taker_id,
            meals_requested,
            meals_offered,
            meals_confirmed,
            meals_received,
            meals_distributed
        )
        ORDER BY u.taker_id ASC
    LOOP
        RETURN NEXT public.upsert_fairness_delta(
            v_rec.taker_id,
            v_rec.meals_requested,
            v_rec.meals_offered,
            v_rec.meals_confirmed,
            v_rec.meals_received,
            v_rec.meals_distributed,
            p_period_date
        );
    END LOOP;
END;
$$;

COMMENT ON FUNCTION public.upsert_fairness_delta(INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, DATE) IS
    'Atomically inserts or increments daily fairness_ledger counters while preserving non-negative and distributed <= received invariants.';
COMMENT ON FUNCTION public.record_fairness_batch_deltas(INTEGER[], INTEGER[], INTEGER[], INTEGER[], INTEGER[], INTEGER[], DATE) IS
    'Applies fairness_ledger deltas for multiple takers in ascending taker_id order to avoid lock inversion deadlocks.';
