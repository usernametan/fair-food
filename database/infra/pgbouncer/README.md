# FAIR-FOOD PgBouncer Transaction Pooling Guide

`pgbouncer.ini` configures **transaction-mode connection pooling** between FastAPI/scheduler workers and PostgreSQL 16.

## Why Transaction Pooling?

- FastAPI workers and bursty allocation rollovers open short-lived transactions; multiplexing up to `1000` client connections onto `25`–`80` PostgreSQL server connections prevents connection exhaustion.
- **Migrations bypass PgBouncer:** Always point Alembic (`fairfood_migrator`) directly at PostgreSQL port `5432` because DDL and transactional advisory locks require session affinity.

## RLS Compatibility Contract (Critical)

Because backend connections return to the pool on every `COMMIT`/`ROLLBACK`, **always use `SET LOCAL`** inside transactions—never session-wide `SET`:

```sql
BEGIN;
SET LOCAL app.current_user_id = '42';
SET LOCAL app.current_role    = 'provider';
-- ... queries ...
COMMIT;
```

## SQLAlchemy + psycopg 3 Compatibility

When connecting through PgBouncer `< 1.21` (where protocol-level prepared statements are not tracked), disable client-side prepared statements:

```python
engine = create_engine(
    DATABASE_URL,  # postgresql+psycopg://fairfood_app:<pw>@pgbouncer:6432/fairfood
    connect_args={"prepare_threshold": None},
    pool_pre_ping=True,
)
```

With PgBouncer `>= 1.21`, `max_prepared_statements = 200` enables prepared-statement reuse safely in transaction mode.

## Useful Admin Console Checks

```sql
psql -p 6432 -U fairfood_admin pgbouncer
SHOW POOLS;
SHOW CLIENTS;
SHOW STATS;
RELOAD;
```
