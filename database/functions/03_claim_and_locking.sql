-- FAIR-FOOD Engine Functions (03): SKIP LOCKED claimers & deadlock-safe lock ordering
-- Owner: Person B (database/functions/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views -> seed.
-- Global lock order invariant: food_batches -> allocations -> taker_profiles (ORDER BY id ASC).

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- claim_due_open_batches: multi-worker safe batch window-close claimer
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.claim_due_open_batches(
    p_now   TIMESTAMPTZ DEFAULT NOW(),
    p_limit INTEGER     DEFAULT 25
)
RETURNS SETOF public.food_batches
LANGUAGE plpgsql
AS $$
DECLARE
    v_now   TIMESTAMPTZ;
    v_limit INTEGER;
BEGIN
    v_now := COALESCE(p_now, NOW());
    v_limit := LEAST(500, GREATEST(1, COALESCE(p_limit, 25)));

    RETURN QUERY
    WITH candidates AS (
        SELECT fb.id
        FROM public.food_batches AS fb
        WHERE fb.status IN ('open', 'partially_allocated')
          AND fb.safety_confirmed = TRUE
          AND fb.auto_allocate_paused = FALSE
          AND fb.remaining_quantity > 0
          AND fb.request_window_ends_at <= v_now
          AND fb.pickup_end > v_now
        ORDER BY fb.request_window_ends_at ASC, fb.id ASC
        LIMIT v_limit
        FOR UPDATE SKIP LOCKED
    )
    SELECT fb.*
    FROM public.food_batches AS fb
    INNER JOIN candidates AS c ON c.id = fb.id
    ORDER BY fb.request_window_ends_at ASC, fb.id ASC;
END;
$$;

-- ---------------------------------------------------------------------------
-- claim_expired_allocations: multi-worker safe confirmation TTL claimer
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.claim_expired_allocations(
    p_now   TIMESTAMPTZ DEFAULT NOW(),
    p_limit INTEGER     DEFAULT 50
)
RETURNS SETOF public.allocations
LANGUAGE plpgsql
AS $$
DECLARE
    v_now   TIMESTAMPTZ;
    v_limit INTEGER;
BEGIN
    v_now := COALESCE(p_now, NOW());
    v_limit := LEAST(1000, GREATEST(1, COALESCE(p_limit, 50)));

    RETURN QUERY
    WITH candidates AS (
        SELECT a.id
        FROM public.allocations AS a
        WHERE a.status = 'awaiting_confirmation'
          AND a.confirm_expires_at IS NOT NULL
          AND a.confirm_expires_at <= v_now
        ORDER BY a.confirm_expires_at ASC, a.id ASC
        LIMIT v_limit
        FOR UPDATE SKIP LOCKED
    )
    SELECT a.*
    FROM public.allocations AS a
    INNER JOIN candidates AS c ON c.id = a.id
    ORDER BY a.confirm_expires_at ASC, a.id ASC;
END;
$$;

-- ---------------------------------------------------------------------------
-- lock_batch_and_takers: enforces food_batches -> taker_profiles (id ASC)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.lock_batch_and_takers(
    p_batch_id  INTEGER,
    p_taker_ids INTEGER[] DEFAULT NULL
)
RETURNS TABLE (
    locked_batch_id  INTEGER,
    locked_taker_ids INTEGER[]
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_batch_id  INTEGER;
    v_taker_ids INTEGER[];
BEGIN
    IF p_batch_id IS NULL OR p_batch_id <= 0 THEN
        RAISE EXCEPTION 'lock_batch_and_takers: invalid batch_id (%)', p_batch_id
            USING ERRCODE = '22023';
    END IF;

    -- Step 1: always lock food_batches first
    SELECT fb.id
    INTO v_batch_id
    FROM public.food_batches AS fb
    WHERE fb.id = p_batch_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'lock_batch_and_takers: food_batch % not found', p_batch_id
            USING ERRCODE = 'P0002';
    END IF;

    -- Step 2: lock taker_profiles strictly in ascending id order
    IF p_taker_ids IS NOT NULL AND COALESCE(array_length(p_taker_ids, 1), 0) > 0 THEN
        SELECT COALESCE(array_agg(t.id ORDER BY t.id ASC), ARRAY[]::INTEGER[])
        INTO v_taker_ids
        FROM (
            SELECT tp.id
            FROM public.taker_profiles AS tp
            WHERE tp.id = ANY (p_taker_ids)
            ORDER BY tp.id ASC
            FOR UPDATE
        ) AS t;
    ELSE
        v_taker_ids := ARRAY[]::INTEGER[];
    END IF;

    RETURN QUERY SELECT v_batch_id, v_taker_ids;
END;
$$;

COMMENT ON FUNCTION public.claim_due_open_batches(TIMESTAMPTZ, INTEGER) IS
    'Locks and returns up to p_limit open/partially_allocated batches ready for allocation using FOR UPDATE SKIP LOCKED.';
COMMENT ON FUNCTION public.claim_expired_allocations(TIMESTAMPTZ, INTEGER) IS
    'Locks and returns up to p_limit awaiting_confirmation allocations past confirm_expires_at using FOR UPDATE SKIP LOCKED.';
COMMENT ON FUNCTION public.lock_batch_and_takers(INTEGER, INTEGER[]) IS
    'Acquires row locks in global deadlock-safe order: food_batches first, then taker_profiles ordered by id ASC.';
