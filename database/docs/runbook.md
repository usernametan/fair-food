# FAIR-FOOD Database Operations Runbook (Engine Layer)

> **Scope:** Operational procedures for the PostgreSQL 16 + PostGIS engine layer (`database/schema/engine/`, `functions/`, `views/`, `seed/`, `ops/`). For core schema reference and entity diagrams, see [`schema.md`](./schema.md).

---

## 1. Strict SQL Execution Order

Always apply files in this exact sequence on a fresh database:

1. `database/infra/init/01_extensions.sql` (PostGIS & extensions)
2. `database/schema/core/01_identity.sql` .. `04_indexes.sql`
3. `database/schema/engine/01_engine_config.sql` .. `06_engine_indexes.sql`
4. `database/functions/01_fairness_upsert.sql` .. `04_score_recalculation.sql`
5. `database/views/01_admin_live_kpis.sql` .. `05_reconciliation.sql`
6. `database/seed/01_seed_data.sql` *(placeholder hashes only — run `backend/seed.py` for live login credentials)*
7. `database/ops/01_maintenance_and_partitions.sql`

Verify with the offline test suite (and live tests when `DATABASE_URL` is exported):

```bash
pytest -q database/tests/engine/test_engine_db.py
```

---

## 2. Backups & Point-in-Time Recovery (PITR)

- **Logical backup (quick snapshot / pre-migration safety):**
  ```bash
  pg_dump --format=custom --no-owner --no-acl --file="fairfood_$(date -u +%Y%m%dT%H%M%SZ).dump" "$DATABASE_URL"
  ```
- **Physical backup & PITR (production):**
  - Configure `pgBackRest` using `database/infra/pgbackrest.conf.example`.
  - Schedule a weekly full backup, daily differential backup, and continuous WAL archiving (`archive_mode = on`).
  - Test restores monthly into an isolated staging container and verify `SELECT * FROM public.v_admin_live_kpis;`.
- **Restore a logical dump:**
  ```bash
  pg_restore --clean --if-exists --no-owner --no-acl --dbname="$DATABASE_URL" fairfood_<timestamp>.dump
  ```

---

## 3. Vacuum, Analyze & Slow-Query Monitoring

High-churn tables: `food_batches`, `allocations`, `notifications`, `fairness_ledger`, and `optimization_runs`.

- **Manual refresh after bulk seed or simulation load:**
  ```sql
  VACUUM (ANALYZE) public.food_batches, public.allocations, public.fairness_ledger, public.optimization_runs;
  ```
- **Check dead tuples, unused indexes, and `pg_stat_statements`:** run the audit queries in [`database/ops/01_maintenance_and_partitions.sql`](../ops/01_maintenance_and_partitions.sql) (Section 3).
- **Verify hot query plans:** run the `EXPLAIN (ANALYZE, BUFFERS)` templates in Section 4 of the same file. Confirm:
  - `claim_due_open_batches` uses an index scan with `SKIP LOCKED`
  - unread inbox queries hit `idx_notifications_user_unread_created`
  - JSONB replay queries hit `idx_optimization_runs_input_gin`

---

## 4. Partitioning & Retention Maintenance

1. **Pre-create next month's partitions** (safe to run even before tables are declaratively partitioned — returns `SKIPPED` cleanly):
   ```sql
   SELECT public.ensure_monthly_partition('audit_logs', (date_trunc('month', NOW()) + INTERVAL '1 month')::DATE);
   SELECT public.ensure_monthly_partition('optimization_runs', (date_trunc('month', NOW()) + INTERVAL '1 month')::DATE);
   ```
2. **Prune old read notifications** (always dry-run first; minimum retention is 7 days):
   ```sql
   SELECT public.prune_read_notifications(90, TRUE);   -- dry run count
   SELECT public.prune_read_notifications(90, FALSE);  -- delete
   ```
   Never delete `audit_logs` or `optimization_runs` without exporting to cold archive first.

---

## 5. Deadlocks & Concurrency Troubleshooting

- **Global lock order invariant:** Every transaction mutating allocation state **must** acquire row locks in this exact order:
  1. `food_batches`
  2. `allocations`
  3. `taker_profiles` (strictly `ORDER BY id ASC`)
- Use `public.lock_batch_and_takers(batch_id, taker_ids)` instead of ad-hoc `SELECT ... FOR UPDATE`.
- Use `public.claim_due_open_batches(NOW(), 25)` and `public.claim_expired_allocations(NOW(), 50)` for multi-worker schedulers (`FOR UPDATE SKIP LOCKED`).
- Use `public.upsert_fairness_delta(...)` / `public.record_fairness_batch_deltas(...)` instead of `SELECT`-then-`INSERT`.
- Inspect blocked sessions during incidents:
  ```sql
  SELECT pid, wait_event_type, wait_event, state, LEFT(query, 120) AS query
  FROM pg_stat_activity
  WHERE datname = current_database() AND state <> 'idle'
  ORDER BY query_start ASC;
  ```

---

## 6. Counter Drift Reconciliation & Invariants

Run these checks after incidents, manual SQL fixes, or bulk imports:

```sql
-- 1. Check food_batches meal conservation (must return 0 rows)
SELECT * FROM public.v_batch_quantity_invariants;

-- 2. Audit denormalized profile counters (dry run)
SELECT * FROM public.reconcile_profile_counters(TRUE);

-- 3. Repair drifted counters and recalculate Bayesian quality/reliability scores
SELECT * FROM public.reconcile_profile_counters(FALSE);
```

If `v_batch_quantity_invariants` returns rows, inspect `audit_logs` for that `target_id` before adjusting `remaining_quantity` manually.

---

## 7. Module 4.10 Simulation & Benchmarking

```bash
python3 database/seed/generate_sim_data.py \
  --days 14 --batches-per-day 3 --seed 42 --output /tmp/fairfood_sim.sql
psql "$DATABASE_URL" -f /tmp/fairfood_sim.sql
```

Inspect benchmark outputs:

```sql
SELECT * FROM public.v_fairness_disparity;
SELECT * FROM public.v_solver_benchmark_summary;
SELECT * FROM public.v_solver_daily_trends;
```
