-- FAIR-FOOD Infrastructure (07): Streaming Replication Slot & Replica Role Setup
-- Owner: Person A (database/infra/)
-- Run on the PRIMARY PostgreSQL 16 node before bringing up postgres-replica.
--
-- Prerequisites in postgresql.conf (included via postgresql.conf.snippet):
--   wal_level = replica
--   max_wal_senders >= 5
--   max_replication_slots >= 5
--   wal_keep_size = 512MB  (safety net when a slot is temporarily lagging)
--
-- Corresponding pg_hba.conf rule (restrict to internal Docker/VPC subnet):
--   host replication fairfood_replicator 172.16.0.0/12 scram-sha-256
--
-- Never commit real replication passwords; inject securely after running:
--   ALTER ROLE fairfood_replicator WITH LOGIN PASSWORD '<from-secret-manager>';

SET TIME ZONE 'UTC';

-- ---------------------------------------------------------------------------
-- 1. Idempotent replication role (NOLOGIN template, no hardcoded secrets)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fairfood_replicator') THEN
        CREATE ROLE fairfood_replicator
            NOLOGIN
            REPLICATION
            NOSUPERUSER
            NOCREATEDB
            NOCREATEROLE
            CONNECTION LIMIT 5;
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 2. Physical replication slot for postgres-replica (prevents premature WAL removal)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_replication_slots WHERE slot_name = 'fairfood_replica_slot'
    ) THEN
        PERFORM pg_create_physical_replication_slot('fairfood_replica_slot');
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 3. Guardrail: alert/inspect replication slots & retained WAL size
-- ---------------------------------------------------------------------------

SELECT
    slot_name,
    slot_type,
    active,
    restart_lsn,
    pg_size_pretty(
        pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)
    ) AS retained_wal_size
FROM pg_replication_slots
ORDER BY slot_name;

-- ---------------------------------------------------------------------------
-- 4. Replica read-only verification (run on postgres-replica after pg_basebackup)
-- ---------------------------------------------------------------------------
-- SELECT pg_is_in_recovery() AS is_standby,
--        pg_last_wal_receive_lsn() AS received_lsn,
--        pg_last_wal_replay_lsn() AS replayed_lsn,
--        pg_last_xact_replay_timestamp() AS last_replay_ts;
