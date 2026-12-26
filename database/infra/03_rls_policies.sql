-- FAIR-FOOD Infrastructure (03): Row-Level Security (RLS) Tenant & Role Isolation
-- Owner: Person A (database/infra/)
-- Requires: schema/core/01..03 and infra/02_roles_and_grants.sql
--
-- Backend transaction contract (use SET LOCAL so PgBouncer transaction pooling stays leak-free):
--   SET LOCAL app.current_user_id = '<int>';
--   SET LOCAL app.current_role    = 'provider' | 'taker' | 'admin' | 'system';

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- Session context helpers (STABLE, safe when GUCs are unset)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS INTEGER
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_user_id', TRUE), '')::INTEGER;
$$;

CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(LOWER(BTRIM(current_setting('app.current_role', TRUE))), '');
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_system()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
    SELECT COALESCE(public.current_app_role() IN ('admin', 'system'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.current_provider_id()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM public.provider_profiles
    WHERE user_id = public.current_app_user_id()
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_taker_id()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM public.taker_profiles
    WHERE user_id = public.current_app_user_id()
    LIMIT 1;
$$;

-- Helper avoids recursive RLS policy evaluation between food_batches and allocations
CREATE OR REPLACE FUNCTION public.taker_has_batch_link(p_batch_id INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.allocations a
        WHERE a.batch_id = p_batch_id AND a.taker_id = public.current_taker_id()
    ) OR EXISTS (
        SELECT 1 FROM public.batch_requests r
        WHERE r.batch_id = p_batch_id AND r.taker_id = public.current_taker_id()
    );
$$;

-- ---------------------------------------------------------------------------
-- 1. provider_profiles
-- ---------------------------------------------------------------------------

ALTER TABLE public.provider_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_provider_profiles_admin_system ON public.provider_profiles;
CREATE POLICY p_provider_profiles_admin_system ON public.provider_profiles
    FOR ALL
    USING (public.is_admin_or_system())
    WITH CHECK (public.is_admin_or_system());

DROP POLICY IF EXISTS p_provider_profiles_self ON public.provider_profiles;
CREATE POLICY p_provider_profiles_self ON public.provider_profiles
    FOR ALL
    USING (public.current_app_role() = 'provider' AND user_id = public.current_app_user_id())
    WITH CHECK (public.current_app_role() = 'provider' AND user_id = public.current_app_user_id());

DROP POLICY IF EXISTS p_provider_profiles_taker_read_linked ON public.provider_profiles;
CREATE POLICY p_provider_profiles_taker_read_linked ON public.provider_profiles
    FOR SELECT
    USING (
        public.current_app_role() = 'taker'
        AND EXISTS (
            SELECT 1
            FROM public.food_batches b
            JOIN public.allocations a ON a.batch_id = b.id
            WHERE b.provider_id = provider_profiles.id
              AND a.taker_id = public.current_taker_id()
        )
    );

-- ---------------------------------------------------------------------------
-- 2. taker_profiles
-- ---------------------------------------------------------------------------

ALTER TABLE public.taker_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_taker_profiles_admin_system ON public.taker_profiles;
CREATE POLICY p_taker_profiles_admin_system ON public.taker_profiles
    FOR ALL
    USING (public.is_admin_or_system())
    WITH CHECK (public.is_admin_or_system());

DROP POLICY IF EXISTS p_taker_profiles_self ON public.taker_profiles;
CREATE POLICY p_taker_profiles_self ON public.taker_profiles
    FOR ALL
    USING (public.current_app_role() = 'taker' AND user_id = public.current_app_user_id())
    WITH CHECK (public.current_app_role() = 'taker' AND user_id = public.current_app_user_id());

-- Providers may only see taker profiles linked to an allocation on one of their batches
DROP POLICY IF EXISTS p_taker_profiles_provider_read_assigned ON public.taker_profiles;
CREATE POLICY p_taker_profiles_provider_read_assigned ON public.taker_profiles
    FOR SELECT
    USING (
        public.current_app_role() = 'provider'
        AND EXISTS (
            SELECT 1
            FROM public.allocations a
            JOIN public.food_batches b ON b.id = a.batch_id
            WHERE a.taker_id = taker_profiles.id
              AND b.provider_id = public.current_provider_id()
        )
    );

-- ---------------------------------------------------------------------------
-- 3. food_batches
-- ---------------------------------------------------------------------------

ALTER TABLE public.food_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_food_batches_admin_system ON public.food_batches;
CREATE POLICY p_food_batches_admin_system ON public.food_batches
    FOR ALL
    USING (public.is_admin_or_system())
    WITH CHECK (public.is_admin_or_system());

DROP POLICY IF EXISTS p_food_batches_provider_own ON public.food_batches;
CREATE POLICY p_food_batches_provider_own ON public.food_batches
    FOR ALL
    USING (
        public.current_app_role() = 'provider'
        AND provider_id = public.current_provider_id()
    )
    WITH CHECK (
        public.current_app_role() = 'provider'
        AND provider_id = public.current_provider_id()
    );

DROP POLICY IF EXISTS p_food_batches_taker_read ON public.food_batches;
CREATE POLICY p_food_batches_taker_read ON public.food_batches
    FOR SELECT
    USING (
        public.current_app_role() = 'taker'
        AND (
            (status = 'open' AND safety_confirmed = TRUE AND remaining_quantity > 0)
            OR public.taker_has_batch_link(id)
        )
    );

-- ---------------------------------------------------------------------------
-- 4. batch_requests (strict privacy: providers CANNOT read individual requests)
-- ---------------------------------------------------------------------------

ALTER TABLE public.batch_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_batch_requests_admin_system ON public.batch_requests;
CREATE POLICY p_batch_requests_admin_system ON public.batch_requests
    FOR ALL
    USING (public.is_admin_or_system())
    WITH CHECK (public.is_admin_or_system());

DROP POLICY IF EXISTS p_batch_requests_taker_own ON public.batch_requests;
CREATE POLICY p_batch_requests_taker_own ON public.batch_requests
    FOR ALL
    USING (
        public.current_app_role() = 'taker'
        AND taker_id = public.current_taker_id()
    )
    WITH CHECK (
        public.current_app_role() = 'taker'
        AND taker_id = public.current_taker_id()
    );

-- ---------------------------------------------------------------------------
-- 5. allocations
-- ---------------------------------------------------------------------------

ALTER TABLE public.allocations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_allocations_admin_system ON public.allocations;
CREATE POLICY p_allocations_admin_system ON public.allocations
    FOR ALL
    USING (public.is_admin_or_system())
    WITH CHECK (public.is_admin_or_system());

DROP POLICY IF EXISTS p_allocations_taker_own ON public.allocations;
CREATE POLICY p_allocations_taker_own ON public.allocations
    FOR SELECT
    USING (
        public.current_app_role() = 'taker'
        AND taker_id = public.current_taker_id()
    );

DROP POLICY IF EXISTS p_allocations_taker_update_own ON public.allocations;
CREATE POLICY p_allocations_taker_update_own ON public.allocations
    FOR UPDATE
    USING (
        public.current_app_role() = 'taker'
        AND taker_id = public.current_taker_id()
    )
    WITH CHECK (
        public.current_app_role() = 'taker'
        AND taker_id = public.current_taker_id()
    );

DROP POLICY IF EXISTS p_allocations_provider_own_batch ON public.allocations;
CREATE POLICY p_allocations_provider_own_batch ON public.allocations
    FOR SELECT
    USING (
        public.current_app_role() = 'provider'
        AND EXISTS (
            SELECT 1 FROM public.food_batches b
            WHERE b.id = allocations.batch_id
              AND b.provider_id = public.current_provider_id()
        )
    );

DROP POLICY IF EXISTS p_allocations_provider_update_own_batch ON public.allocations;
CREATE POLICY p_allocations_provider_update_own_batch ON public.allocations
    FOR UPDATE
    USING (
        public.current_app_role() = 'provider'
        AND EXISTS (
            SELECT 1 FROM public.food_batches b
            WHERE b.id = allocations.batch_id
              AND b.provider_id = public.current_provider_id()
        )
    )
    WITH CHECK (
        public.current_app_role() = 'provider'
        AND EXISTS (
            SELECT 1 FROM public.food_batches b
            WHERE b.id = allocations.batch_id
              AND b.provider_id = public.current_provider_id()
        )
    );
