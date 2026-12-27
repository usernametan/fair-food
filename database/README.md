# FAIR-FOOD Database Layer

Standalone PostgreSQL 16 + PostGIS 3.4 + Redis 7 database package designed to match the FAIR-FOOD FastAPI/SQLAlchemy 2.0 backend schema while hardening integrity, concurrency, geospatial indexing, observability, and migrations.

## Directory Ownership (Conflict-Free Collaboration)

| Path | Owner | Responsibility |
| --- | --- | --- |
| `database/infra/` | Person A | Docker Compose, extensions, roles/grants, RLS, PgBouncer, tuning |
| `database/schema/core/` | Person A | Core OLTP tables (`users`, profiles, `refresh_tokens`, `food_batches`, `batch_requests`, `allocations`) |
| `database/migrations/` | Person A | Alembic configuration and sequential versioned migrations |
| `database/tests/core/` | Person A | Constraint, partial unique index, cascade, migration, and RLS tests |
| `database/docs/schema.md` | Person A | ER diagram, data dictionary, lock-ordering and wiring contract |
| `database/schema/engine/` | Person B | Engine tables (`engine_config`, `fairness_ledger`, `feedback`, `audit_logs`, `notifications`, `optimization_runs`) |
| `database/functions/` | Person B | Atomic upserts, `SKIP LOCKED` claimers, deadlock-safe locks, Bayesian scoring |
| `database/views/` | Person B | Admin KPIs, provider impact, fairness disparity `G`, reconciliation views |
| `database/seed/` | Person B | Demo and multi-day simulation seed scripts |
| `database/ops/` | Person B | Partitioning, archival, backup/restore, and `EXPLAIN` templates |
| `database/tests/engine/` | Person B | Fairness math, concurrency, and reconciliation tests |

## SQL Load Order

When initializing a fresh PostgreSQL instance directly from SQL files:

1. `infra/init/01_extensions.sql`
2. `schema/core/01_identity.sql` → `04_indexes.sql`
3. `schema/engine/01_engine_config.sql` → `06_engine_indexes.sql`
4. `functions/01_fairness_upsert.sql` → `04_score_recalculation.sql`
5. `views/01_admin_live_kpis.sql` → `05_reconciliation.sql`
6. `infra/02_roles_and_grants.sql` → `03_rls_policies.sql` → `04_postgres_tuning.sql`
7. `seed/01_seed_data.sql`

## Quick Start (Local & Production-Shaped Docker)

```bash
# Local dev stack (Postgres 16 + PostGIS + Redis)
cp database/infra/.env.example database/infra/.env
make -f database/infra/Makefile apply-all

# Alembic migrations (always connect directly to port 5432, bypassing PgBouncer)
make -f database/infra/Makefile migrate

# Production-shaped overlay (adds streaming read replica + PgBouncer + resource limits)
docker compose -f database/infra/docker-compose.yml \
               -f database/infra/docker-compose.prod.yml up -d
```

## Key Operations & Verification Scripts

| File | Purpose |
| --- | --- |
| `infra/02_roles_and_grants.sql` | 4 least-privilege roles (`migrator`, `app`, `scheduler`, `analytics`) + column secrecy |
| `infra/03_rls_policies.sql` | 16 RLS policies enforcing tenant/role isolation via `SET LOCAL` GUCs |
| `infra/04_postgres_tuning.sql` | Per-table `fillfactor`, aggressive `autovacuum`, and role-scoped timeouts |
| `infra/05_verify_schema.sql` | Post-deploy verification gate (extensions, 13 tables, constraints, indexes, RLS, roles) |
| `infra/06_monitoring_queries.sql` | Lock-wait blocker tree, `pg_stat_statements`, bloat, cache hit, replica lag |
| `infra/07_replica_replication_setup.sql` | Streaming replication role template & physical replication slot |
| `infra/08_postgis_radius_benchmark.sql` | PostGIS `ST_DWithin` (`GIST`) vs Haversine `EXPLAIN (ANALYZE, BUFFERS)` checks |
| `infra/pgbouncer/` | Transaction-pooling config & SCRAM-SHA-256 `userlist.txt.example` |
| `infra/pgbackrest.conf.example` | Encrypted S3-compatible PITR & continuous async WAL archiving template |
| `migrations/versions/0001..0003` | Baseline v1 → hardening/telemetry → PostGIS & RLS Alembic chain |
| `tests/core/` | Static contract tests + live PostgreSQL constraint, cascade, RLS & infra tests |
| `docs/schema.md` | Mermaid ER diagram, full dictionary, lock-order & backend wiring contract |

## Global Rules

- **UTC everywhere:** All timestamp columns are `TIMESTAMPTZ NOT NULL` stored in UTC.
- **Lock ordering:** Always acquire locks in order `food_batches` → `allocations` → `taker_profiles` (`ORDER BY id ASC`) to prevent deadlocks.
- **PgBouncer + RLS:** Always use transaction-local `SET LOCAL app.current_user_id` / `app.current_role`, never session-wide `SET`.
