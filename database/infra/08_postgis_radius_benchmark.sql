-- FAIR-FOOD Infrastructure (08): PostGIS Spatial Eligibility Query & EXPLAIN Benchmarks
-- Owner: Person A (database/infra/)
-- Compares GIST-indexed ST_DWithin() radius filtering against unindexed Haversine
-- calculation and captures hot-path EXPLAIN (ANALYZE, BUFFERS) templates.

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- 1. Production Module 3 SQL eligibility filter (PostGIS GIST-accelerated)
-- Replace :batch_id with a real open food_batches.id before executing.
-- ---------------------------------------------------------------------------
EXPLAIN (ANALYZE, BUFFERS)
WITH reserved AS (
    SELECT
        taker_id,
        COALESCE(SUM(allocated_meals), 0) AS reserved_meals
    FROM public.allocations
    WHERE status IN ('awaiting_confirmation', 'confirmed')
    GROUP BY taker_id
)
SELECT
    t.id                                                            AS taker_id,
    t.organization_name,
    t.max_capacity_meals - COALESCE(r.reserved_meals, 0)            AS remaining_capacity,
    ROUND((ST_Distance(t.location, b.pickup_location) / 1000.0)::NUMERIC, 3) AS distance_km
FROM public.food_batches b
JOIN public.taker_profiles t
  ON t.is_verified = TRUE
 AND t.location IS NOT NULL
 AND b.pickup_location IS NOT NULL
 AND ST_DWithin(t.location, b.pickup_location, t.service_radius_km * 1000.0)
 AND (
     (b.dietary_type = 'veg' AND t.accepts_veg = TRUE)
     OR (b.dietary_type = 'non_veg' AND t.accepts_non_veg = TRUE)
     OR (b.dietary_type = 'mixed' AND t.accepts_veg = TRUE AND t.accepts_non_veg = TRUE)
 )
 AND (
     t.accepted_categories = '[]'::jsonb
     OR t.accepted_categories @> TO_JSONB(b.category)
 )
JOIN public.users u
  ON u.id = t.user_id
 AND u.is_active = TRUE
LEFT JOIN reserved r
  ON r.taker_id = t.id
WHERE b.id = 1
  AND b.status = 'open'
  AND b.safety_confirmed = TRUE
  AND b.remaining_quantity > 0
  AND t.max_capacity_meals - COALESCE(r.reserved_meals, 0) > 0
ORDER BY distance_km ASC;

-- ---------------------------------------------------------------------------
-- 2. Baseline comparison: unindexed Haversine scan (expected slower at scale)
-- ---------------------------------------------------------------------------
EXPLAIN (ANALYZE, BUFFERS)
SELECT
    t.id AS taker_id,
    6371.0 * 2.0 * ASIN(
        SQRT(
            POWER(SIN(RADIANS(t.latitude - b.latitude) / 2.0), 2)
            + COS(RADIANS(b.latitude)) * COS(RADIANS(t.latitude))
            * POWER(SIN(RADIANS(t.longitude - b.longitude) / 2.0), 2)
        )
    ) AS haversine_km
FROM public.food_batches b
CROSS JOIN public.taker_profiles t
WHERE b.id = 1
  AND t.is_verified = TRUE
  AND 6371.0 * 2.0 * ASIN(
        SQRT(
            POWER(SIN(RADIANS(t.latitude - b.latitude) / 2.0), 2)
            + COS(RADIANS(b.latitude)) * COS(RADIANS(t.latitude))
            * POWER(SIN(RADIANS(t.longitude - b.longitude) / 2.0), 2)
        )
    ) <= t.service_radius_km
ORDER BY haversine_km ASC;

-- ---------------------------------------------------------------------------
-- 3. Hot scheduler & TTL partial-index plan checks
-- ---------------------------------------------------------------------------
EXPLAIN (ANALYZE, BUFFERS)
SELECT id
FROM public.food_batches
WHERE status = 'open'
  AND auto_allocate_paused = FALSE
  AND request_window_ends_at <= NOW();

EXPLAIN (ANALYZE, BUFFERS)
SELECT id
FROM public.allocations
WHERE status = 'awaiting_confirmation'
  AND confirm_expires_at IS NOT NULL
  AND confirm_expires_at <= NOW();
