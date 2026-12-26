-- FAIR-FOOD Core Schema (04): Composite, Partial, PostGIS GIST, and GIN Indexes
-- Owner: Person A (database/schema/core/)
-- Requires: 01_identity.sql, 02_marketplace.sql, 03_allocations.sql

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- Identity & session indexes
-- ---------------------------------------------------------------------------

-- Fast filtering of active users by portal role in admin listings and RBAC checks
CREATE INDEX IF NOT EXISTS idx_users_role_active
    ON public.users (role, is_active);

-- Active (non-revoked) refresh tokens per user for revocation and cleanup jobs
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_active_user
    ON public.refresh_tokens (user_id, expires_at)
    WHERE revoked_at IS NULL;

-- Active verified takers lookup for eligibility and admin filtering
CREATE INDEX IF NOT EXISTS idx_taker_profiles_verified_diet
    ON public.taker_profiles (is_verified, accepts_veg, accepts_non_veg);

-- GIN index on accepted_categories JSONB array for category containment queries (@>)
CREATE INDEX IF NOT EXISTS idx_taker_profiles_accepted_categories_gin
    ON public.taker_profiles USING GIN (accepted_categories);

-- ---------------------------------------------------------------------------
-- Geospatial indexes (PostGIS GIST on WGS84 GEOGRAPHY points)
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_provider_profiles_location_gist
    ON public.provider_profiles USING GIST (location)
    WHERE location IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_taker_profiles_location_gist
    ON public.taker_profiles USING GIST (location)
    WHERE location IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_food_batches_pickup_location_gist
    ON public.food_batches USING GIST (pickup_location)
    WHERE pickup_location IS NOT NULL;

-- ---------------------------------------------------------------------------
-- food_batches hot-path indexes
-- ---------------------------------------------------------------------------

-- Scheduler query: list_due_open_batch_ids(now)
CREATE INDEX IF NOT EXISTS idx_batches_due_open
    ON public.food_batches (request_window_ends_at)
    WHERE status = 'open' AND auto_allocate_paused = FALSE;

-- Taker feed query: list_open_live_batches(now)
CREATE INDEX IF NOT EXISTS idx_batches_open_live
    ON public.food_batches (request_window_ends_at, pickup_end)
    WHERE status = 'open' AND safety_confirmed = TRUE AND remaining_quantity > 0;

-- Scheduler expiry sweep: list_past_pickup_batches(now)
CREATE INDEX IF NOT EXISTS idx_batches_past_pickup
    ON public.food_batches (pickup_end)
    WHERE status IN ('open', 'unallocated');

-- Provider dashboard query: list_batches_by_provider(provider_id)
CREATE INDEX IF NOT EXISTS idx_batches_provider_created_desc
    ON public.food_batches (provider_id, created_at DESC, id DESC);

-- ---------------------------------------------------------------------------
-- batch_requests hot-path indexes
-- ---------------------------------------------------------------------------

-- Allocation engine: list_requests_for_batch(batch_id, status='pending') ordered FIFO
CREATE INDEX IF NOT EXISTS idx_requests_batch_status_created
    ON public.batch_requests (batch_id, status, created_at ASC, id ASC);

-- Taker activity feed: list_requests_for_taker(taker_id)
CREATE INDEX IF NOT EXISTS idx_requests_taker_created_desc
    ON public.batch_requests (taker_id, created_at DESC, id DESC);

-- ---------------------------------------------------------------------------
-- allocations hot-path indexes
-- ---------------------------------------------------------------------------

-- Conservation check & batch allocation list: sum_active_allocated_meals(batch_id)
CREATE INDEX IF NOT EXISTS idx_allocations_batch_status
    ON public.allocations (batch_id, status, created_at ASC);

-- Taker capacity & history: sum_taker_reserved_meals(taker_id) & list_allocations_for_taker
CREATE INDEX IF NOT EXISTS idx_allocations_taker_status_created
    ON public.allocations (taker_id, status, created_at DESC);

-- Scheduler TTL expiry sweep: list_expired_confirmation_allocation_ids(now)
CREATE INDEX IF NOT EXISTS idx_allocations_expiring
    ON public.allocations (confirm_expires_at)
    WHERE status = 'awaiting_confirmation' AND confirm_expires_at IS NOT NULL;
