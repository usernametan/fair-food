"""Enable PostGIS geography columns, GIST indexes, geo sync triggers, and RLS policies.

Revision ID: 0003_postgis_and_rls
Revises: 0002_hardening_and_telemetry
Create Date: 2026-12-26 21:06:00+00:00
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0003_postgis_and_rls"
down_revision: str | None = "0002_hardening_and_telemetry"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

RLS_TABLES = (
    "provider_profiles",
    "taker_profiles",
    "food_batches",
    "batch_requests",
    "allocations",
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        # PostGIS GEOGRAPHY columns and Row-Level Security are PostgreSQL-specific.
        return

    # 1. Enable PostGIS extension
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis;")

    # 2. Add WGS84 GEOGRAPHY(Point, 4326) columns
    op.execute(
        "ALTER TABLE public.provider_profiles "
        "ADD COLUMN IF NOT EXISTS location GEOGRAPHY(Point, 4326);"
    )
    op.execute(
        "ALTER TABLE public.taker_profiles "
        "ADD COLUMN IF NOT EXISTS location GEOGRAPHY(Point, 4326);"
    )
    op.execute(
        "ALTER TABLE public.food_batches "
        "ADD COLUMN IF NOT EXISTS pickup_location GEOGRAPHY(Point, 4326);"
    )

    # 3. Backfill geography columns from existing latitude / longitude values
    op.execute(
        """
        UPDATE public.provider_profiles
        SET location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::GEOGRAPHY
        WHERE location IS NULL;
        """
    )
    op.execute(
        """
        UPDATE public.taker_profiles
        SET location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::GEOGRAPHY
        WHERE location IS NULL;
        """
    )
    op.execute(
        """
        UPDATE public.food_batches
        SET pickup_location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::GEOGRAPHY
        WHERE pickup_location IS NULL;
        """
    )

    # 4. Install geography sync trigger functions & triggers
    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.sync_location_from_latlon()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $$
        BEGIN
            IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
                NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::GEOGRAPHY;
            ELSE
                NEW.location := NULL;
            END IF;
            RETURN NEW;
        END;
        $$;

        CREATE OR REPLACE FUNCTION public.sync_pickup_location_from_latlon()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $$
        BEGIN
            IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
                NEW.pickup_location := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::GEOGRAPHY;
            ELSE
                NEW.pickup_location := NULL;
            END IF;
            RETURN NEW;
        END;
        $$;
        """
    )

    op.execute(
        "DROP TRIGGER IF EXISTS trg_provider_profiles_sync_location ON public.provider_profiles;"
    )
    op.execute(
        """
        CREATE TRIGGER trg_provider_profiles_sync_location
            BEFORE INSERT OR UPDATE OF latitude, longitude ON public.provider_profiles
            FOR EACH ROW EXECUTE FUNCTION public.sync_location_from_latlon();
        """
    )

    op.execute(
        "DROP TRIGGER IF EXISTS trg_taker_profiles_sync_location ON public.taker_profiles;"
    )
    op.execute(
        """
        CREATE TRIGGER trg_taker_profiles_sync_location
            BEFORE INSERT OR UPDATE OF latitude, longitude ON public.taker_profiles
            FOR EACH ROW EXECUTE FUNCTION public.sync_location_from_latlon();
        """
    )

    op.execute(
        "DROP TRIGGER IF EXISTS trg_food_batches_sync_pickup_location ON public.food_batches;"
    )
    op.execute(
        """
        CREATE TRIGGER trg_food_batches_sync_pickup_location
            BEFORE INSERT OR UPDATE OF latitude, longitude ON public.food_batches
            FOR EACH ROW EXECUTE FUNCTION public.sync_pickup_location_from_latlon();
        """
    )

    # 5. Build spatial GIST indexes
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_provider_profiles_location_gist "
        "ON public.provider_profiles USING GIST (location) WHERE location IS NOT NULL;"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_taker_profiles_location_gist "
        "ON public.taker_profiles USING GIST (location) WHERE location IS NOT NULL;"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_food_batches_pickup_location_gist "
        "ON public.food_batches USING GIST (pickup_location) WHERE pickup_location IS NOT NULL;"
    )

    # 6. Install RLS session context helpers
    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.current_app_user_id()
        RETURNS INTEGER LANGUAGE sql STABLE AS $$
            SELECT NULLIF(current_setting('app.current_user_id', TRUE), '')::INTEGER;
        $$;

        CREATE OR REPLACE FUNCTION public.current_app_role()
        RETURNS TEXT LANGUAGE sql STABLE AS $$
            SELECT NULLIF(LOWER(BTRIM(current_setting('app.current_role', TRUE))), '');
        $$;

        CREATE OR REPLACE FUNCTION public.is_admin_or_system()
        RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
            SELECT COALESCE(public.current_app_role() IN ('admin', 'system'), FALSE);
        $$;

        CREATE OR REPLACE FUNCTION public.current_provider_id()
        RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
            SELECT id FROM public.provider_profiles
            WHERE user_id = public.current_app_user_id() LIMIT 1;
        $$;

        CREATE OR REPLACE FUNCTION public.current_taker_id()
        RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
            SELECT id FROM public.taker_profiles
            WHERE user_id = public.current_app_user_id() LIMIT 1;
        $$;

        CREATE OR REPLACE FUNCTION public.taker_has_batch_link(p_batch_id INTEGER)
        RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
            SELECT EXISTS (
                SELECT 1 FROM public.allocations a
                WHERE a.batch_id = p_batch_id AND a.taker_id = public.current_taker_id()
            ) OR EXISTS (
                SELECT 1 FROM public.batch_requests r
                WHERE r.batch_id = p_batch_id AND r.taker_id = public.current_taker_id()
            );
        $$;
        """
    )

    # 7. Enable RLS and attach tenant/role policies (mirrors database/infra/03_rls_policies.sql)
    for tbl in RLS_TABLES:
        op.execute(f"ALTER TABLE public.{tbl} ENABLE ROW LEVEL SECURITY;")

    policy_statements = [
        ("provider_profiles", "p_provider_profiles_admin_system",
         "FOR ALL USING (public.is_admin_or_system()) WITH CHECK (public.is_admin_or_system())"),
        ("provider_profiles", "p_provider_profiles_self",
         "FOR ALL USING (public.current_app_role() = 'provider' AND user_id = public.current_app_user_id()) "
         "WITH CHECK (public.current_app_role() = 'provider' AND user_id = public.current_app_user_id())"),
        ("taker_profiles", "p_taker_profiles_admin_system",
         "FOR ALL USING (public.is_admin_or_system()) WITH CHECK (public.is_admin_or_system())"),
        ("taker_profiles", "p_taker_profiles_self",
         "FOR ALL USING (public.current_app_role() = 'taker' AND user_id = public.current_app_user_id()) "
         "WITH CHECK (public.current_app_role() = 'taker' AND user_id = public.current_app_user_id())"),
        ("food_batches", "p_food_batches_admin_system",
         "FOR ALL USING (public.is_admin_or_system()) WITH CHECK (public.is_admin_or_system())"),
        ("food_batches", "p_food_batches_provider_own",
         "FOR ALL USING (public.current_app_role() = 'provider' AND provider_id = public.current_provider_id()) "
         "WITH CHECK (public.current_app_role() = 'provider' AND provider_id = public.current_provider_id())"),
        ("food_batches", "p_food_batches_taker_read",
         "FOR SELECT USING (public.current_app_role() = 'taker' AND "
         "((status = 'open' AND safety_confirmed = TRUE AND remaining_quantity > 0) "
         "OR public.taker_has_batch_link(id)))"),
        ("batch_requests", "p_batch_requests_admin_system",
         "FOR ALL USING (public.is_admin_or_system()) WITH CHECK (public.is_admin_or_system())"),
        ("batch_requests", "p_batch_requests_taker_own",
         "FOR ALL USING (public.current_app_role() = 'taker' AND taker_id = public.current_taker_id()) "
         "WITH CHECK (public.current_app_role() = 'taker' AND taker_id = public.current_taker_id())"),
        ("allocations", "p_allocations_admin_system",
         "FOR ALL USING (public.is_admin_or_system()) WITH CHECK (public.is_admin_or_system())"),
        ("allocations", "p_allocations_taker_own",
         "FOR SELECT USING (public.current_app_role() = 'taker' AND taker_id = public.current_taker_id())"),
        ("allocations", "p_allocations_provider_own_batch",
         "FOR SELECT USING (public.current_app_role() = 'provider' AND EXISTS ("
         "SELECT 1 FROM public.food_batches b WHERE b.id = allocations.batch_id "
         "AND b.provider_id = public.current_provider_id()))"),
    ]
    for tbl, name, clause in policy_statements:
        op.execute(f"DROP POLICY IF EXISTS {name} ON public.{tbl};")
        op.execute(f"CREATE POLICY {name} ON public.{tbl} {clause};")


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for tbl in RLS_TABLES:
        op.execute(f"ALTER TABLE public.{tbl} DISABLE ROW LEVEL SECURITY;")

    for tbl, name in (
        ("allocations", "p_allocations_provider_own_batch"),
        ("allocations", "p_allocations_taker_own"),
        ("allocations", "p_allocations_admin_system"),
        ("batch_requests", "p_batch_requests_taker_own"),
        ("batch_requests", "p_batch_requests_admin_system"),
        ("food_batches", "p_food_batches_taker_read"),
        ("food_batches", "p_food_batches_provider_own"),
        ("food_batches", "p_food_batches_admin_system"),
        ("taker_profiles", "p_taker_profiles_self"),
        ("taker_profiles", "p_taker_profiles_admin_system"),
        ("provider_profiles", "p_provider_profiles_self"),
        ("provider_profiles", "p_provider_profiles_admin_system"),
    ):
        op.execute(f"DROP POLICY IF EXISTS {name} ON public.{tbl};")

    for fn in (
        "taker_has_batch_link(INTEGER)",
        "current_taker_id()",
        "current_provider_id()",
        "is_admin_or_system()",
        "current_app_role()",
        "current_app_user_id()",
    ):
        op.execute(f"DROP FUNCTION IF EXISTS public.{fn};")

    for idx in (
        "idx_food_batches_pickup_location_gist",
        "idx_taker_profiles_location_gist",
        "idx_provider_profiles_location_gist",
    ):
        op.execute(f"DROP INDEX IF EXISTS public.{idx};")

    op.execute(
        "DROP TRIGGER IF EXISTS trg_food_batches_sync_pickup_location ON public.food_batches;"
    )
    op.execute(
        "DROP TRIGGER IF EXISTS trg_taker_profiles_sync_location ON public.taker_profiles;"
    )
    op.execute(
        "DROP TRIGGER IF EXISTS trg_provider_profiles_sync_location ON public.provider_profiles;"
    )
    op.execute("DROP FUNCTION IF EXISTS public.sync_pickup_location_from_latlon();")
    op.execute("DROP FUNCTION IF EXISTS public.sync_location_from_latlon();")

    op.execute("ALTER TABLE public.food_batches DROP COLUMN IF EXISTS pickup_location;")
    op.execute("ALTER TABLE public.taker_profiles DROP COLUMN IF EXISTS location;")
    op.execute("ALTER TABLE public.provider_profiles DROP COLUMN IF EXISTS location;")
