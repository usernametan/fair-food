-- FAIR-FOOD PostgreSQL 16 Initialization: Required Extensions & Session Defaults
-- Runs automatically on first container startup via /docker-entrypoint-initdb.d/.
-- Safe to re-run manually because every statement is idempotent.

SET TIME ZONE 'UTC';

-- PostGIS for WGS84 GEOGRAPHY(Point, 4326) storage and GIST spatial radius queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- Cryptographic helpers (UUID generation, HMAC/digest utilities)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Query execution statistics for slow-query audits and EXPLAIN tuning
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- Enforce UTC as the default timezone for all future connections to this database
DO $$
BEGIN
    EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC');
END
$$;
