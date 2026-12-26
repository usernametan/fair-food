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
3. `schema/engine/01_engine_config.sql` → `04_engine_indexes.sql`
4. `functions/01_fairness.sql` → `02_locking_and_scores.sql`
5. `views/01_analytics_views.sql` → `02_reconciliation.sql`
6. `infra/02_roles_and_grants.sql` → `03_rls_policies.sql` → `04_postgres_tuning.sql`
7. `seed/01_seed_data.sql`

## Quick Start (Local Docker)

```bash
cp database/infra/.env.example database/infra/.env
docker compose -f database/infra/docker-compose.yml up -d
```

## Global Rules

- **UTC everywhere:** All timestamp columns are `TIMESTAMPTZ NOT NULL` stored in UTC.
- **Lock ordering:** Always acquire locks in order `food_batches` → `allocations` → `taker_profiles` (`ORDER BY id ASC`) to prevent deadlocks.
