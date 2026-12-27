-- FAIR-FOOD Seed Data (01): Idempotent Bengaluru demo dataset
-- Owner: Person B (database/seed/)
-- Execution order: schema/core/01..04 -> schema/engine/01..06 -> functions/01..04 -> views/01..05 -> seed/01.
-- Matches organizations and coordinates in backend/seed.py.
-- SECURITY: Uses placeholder Argon2id hashes only; run backend/seed.py (or env overrides) for live logins.

SET TIME ZONE 'UTC';

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Singleton runtime configuration
-- ---------------------------------------------------------------------------

INSERT INTO public.engine_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Demo user accounts (placeholder Argon2id hashes — NOT real credentials)
-- ---------------------------------------------------------------------------

INSERT INTO public.users (email, password_hash, full_name, role, is_active)
VALUES
    (
        'admin@fairfood.org',
        '$argon2id$v=19$m=65536,t=3,p=4$DEMO_PLACEHOLDER_SALT$replace_via_backend_seed_py',
        'FAIR-FOOD Administrator',
        'admin',
        TRUE
    ),
    (
        'hotel@fairfood.org',
        '$argon2id$v=19$m=65536,t=3,p=4$DEMO_PLACEHOLDER_SALT$replace_via_backend_seed_py',
        'Arjun Mehta',
        'provider',
        TRUE
    ),
    (
        'canteen@fairfood.org',
        '$argon2id$v=19$m=65536,t=3,p=4$DEMO_PLACEHOLDER_SALT$replace_via_backend_seed_py',
        'Meera Nair',
        'provider',
        TRUE
    ),
    (
        'hope@fairfood.org',
        '$argon2id$v=19$m=65536,t=3,p=4$DEMO_PLACEHOLDER_SALT$replace_via_backend_seed_py',
        'Priya Sharma',
        'taker',
        TRUE
    ),
    (
        'shelter@fairfood.org',
        '$argon2id$v=19$m=65536,t=3,p=4$DEMO_PLACEHOLDER_SALT$replace_via_backend_seed_py',
        'Karthik Rao',
        'taker',
        TRUE
    ),
    (
        'care@fairfood.org',
        '$argon2id$v=19$m=65536,t=3,p=4$DEMO_PLACEHOLDER_SALT$replace_via_backend_seed_py',
        'Ananya Iyer',
        'taker',
        TRUE
    )
ON CONFLICT (email) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Provider profiles (Bengaluru hotels & canteens)
-- ---------------------------------------------------------------------------

INSERT INTO public.provider_profiles (
    user_id,
    organization_name,
    provider_type,
    contact_phone,
    address,
    latitude,
    longitude,
    quality_score,
    rating_count,
    completed_donations,
    total_meals_donated
)
SELECT
    u.id,
    v.organization_name,
    v.provider_type,
    v.contact_phone,
    v.address,
    v.latitude,
    v.longitude,
    75.0,
    0,
    0,
    0
FROM (
    VALUES
        (
            'hotel@fairfood.org',
            'Grand Horizon Hotel',
            'hotel',
            '+91-98450-10001',
            '12 MG Road, Bengaluru',
            12.9756::DOUBLE PRECISION,
            77.6066::DOUBLE PRECISION
        ),
        (
            'canteen@fairfood.org',
            'TechPark Central Canteen',
            'canteen',
            '+91-98450-10002',
            '80 Feet Road, Koramangala, Bengaluru',
            12.9352::DOUBLE PRECISION,
            77.6245::DOUBLE PRECISION
        )
) AS v (email, organization_name, provider_type, contact_phone, address, latitude, longitude)
INNER JOIN public.users AS u ON u.email = v.email
ON CONFLICT (user_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. Taker profiles (Bengaluru kitchens, shelters, NGOs)
-- ---------------------------------------------------------------------------

INSERT INTO public.taker_profiles (
    user_id,
    organization_name,
    taker_type,
    contact_phone,
    address,
    latitude,
    longitude,
    service_radius_km,
    typical_beneficiaries,
    max_capacity_meals,
    accepted_categories,
    accepts_veg,
    accepts_non_veg,
    reliability_score,
    completed_pickups,
    avoidable_failures,
    is_verified
)
SELECT
    u.id,
    v.organization_name,
    v.taker_type,
    v.contact_phone,
    v.address,
    v.latitude,
    v.longitude,
    v.service_radius_km,
    v.typical_beneficiaries,
    v.max_capacity_meals,
    '[]'::jsonb,
    v.accepts_veg,
    v.accepts_non_veg,
    75.0,
    0,
    0,
    TRUE
FROM (
    VALUES
        (
            'hope@fairfood.org',
            'Hope Community Kitchen',
            'community_kitchen',
            '+91-98450-20001',
            '100 Feet Road, Indiranagar, Bengaluru',
            12.9784::DOUBLE PRECISION,
            77.6408::DOUBLE PRECISION,
            20.0::DOUBLE PRECISION,
            60,
            80,
            TRUE,
            TRUE
        ),
        (
            'shelter@fairfood.org',
            'Mercy Night Shelter',
            'shelter',
            '+91-98450-20002',
            'Broadway Road, Shivajinagar, Bengaluru',
            12.9857::DOUBLE PRECISION,
            77.6057::DOUBLE PRECISION,
            15.0::DOUBLE PRECISION,
            45,
            60,
            TRUE,
            FALSE
        ),
        (
            'care@fairfood.org',
            'Care & Share NGO',
            'ngo',
            '+91-98450-20003',
            '4th Block, Jayanagar, Bengaluru',
            12.9279::DOUBLE PRECISION,
            77.5835::DOUBLE PRECISION,
            25.0::DOUBLE PRECISION,
            75,
            100,
            TRUE,
            TRUE
        )
) AS v (
    email, organization_name, taker_type, contact_phone, address,
    latitude, longitude, service_radius_km, typical_beneficiaries,
    max_capacity_meals, accepts_veg, accepts_non_veg
)
INNER JOIN public.users AS u ON u.email = v.email
ON CONFLICT (user_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. Initial sample food batches (inserted only when table is empty)
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    v_batch_count  INTEGER;
    v_hotel_id     INTEGER;
    v_canteen_id   INTEGER;
    v_window_mins  INTEGER;
BEGIN
    SELECT COUNT(*)::INTEGER INTO v_batch_count FROM public.food_batches;
    IF v_batch_count > 0 THEN
        RETURN;
    END IF;

    SELECT pp.id INTO v_hotel_id
    FROM public.provider_profiles AS pp
    INNER JOIN public.users AS u ON u.id = pp.user_id
    WHERE u.email = 'hotel@fairfood.org';

    SELECT pp.id INTO v_canteen_id
    FROM public.provider_profiles AS pp
    INNER JOIN public.users AS u ON u.id = pp.user_id
    WHERE u.email = 'canteen@fairfood.org';

    SELECT COALESCE(ec.request_window_minutes, 10)
    INTO v_window_mins
    FROM public.engine_config AS ec
    WHERE ec.id = 1;

    IF v_hotel_id IS NOT NULL THEN
        INSERT INTO public.food_batches (
            provider_id, title, category, dietary_type,
            total_quantity, remaining_quantity,
            prepared_at, pickup_end, request_window_ends_at,
            pickup_address, latitude, longitude,
            description, handling_notes,
            safety_confirmed, auto_allocate_paused, status
        )
        VALUES (
            v_hotel_id,
            'Buffet Surplus — Veg Pulao & Paneer Curry',
            'cooked_meals',
            'veg',
            60,
            60,
            NOW() - INTERVAL '20 minutes',
            NOW() + INTERVAL '3 hours',
            NOW() + make_interval(mins => v_window_mins),
            '12 MG Road, Bengaluru',
            12.9756,
            77.6066,
            'Freshly packed hotel lunch surplus in sealed food-grade trays.',
            'Keep warm; consume within 4 hours.',
            TRUE,
            FALSE,
            'open'
        );
    END IF;

    IF v_canteen_id IS NOT NULL THEN
        INSERT INTO public.food_batches (
            provider_id, title, category, dietary_type,
            total_quantity, remaining_quantity,
            prepared_at, pickup_end, request_window_ends_at,
            pickup_address, latitude, longitude,
            description, handling_notes,
            safety_confirmed, auto_allocate_paused, status
        )
        VALUES (
            v_canteen_id,
            'Canteen Surplus — Mixed Meal Boxes',
            'cooked_meals',
            'mixed',
            45,
            45,
            NOW() - INTERVAL '15 minutes',
            NOW() + INTERVAL '2 hours 30 minutes',
            NOW() + make_interval(mins => v_window_mins),
            '80 Feet Road, Koramangala, Bengaluru',
            12.9352,
            77.6245,
            'Assorted veg and non-veg boxed lunches from corporate canteen.',
            'Bring insulated crates.',
            TRUE,
            FALSE,
            'open'
        );
    END IF;

    INSERT INTO public.audit_logs (actor_email, action, target_type, reason, details_json)
    VALUES (
        'system',
        'system.seeded',
        'system',
        'Initial Bengaluru SQL seed completed',
        jsonb_build_object('source', 'database/seed/01_seed_data.sql', 'batches_inserted', 2)
    );
END
$$;

COMMIT;
