# FAIR-FOOD Database Schema, ER Diagram & Backend Wiring Contract

Owner: **Person A** (`database/docs/schema.md`)  
Target engine: **PostgreSQL 16 + PostGIS 3.4** (fronted by **PgBouncer** in transaction mode + **Redis 7**)

---

## 1. Entity-Relationship Diagram (All 13 Tables)

```mermaid
erDiagram
    users ||--o| provider_profiles : "has provider profile"
    users ||--o| taker_profiles : "has taker profile"
    users ||--o{ refresh_tokens : "owns refresh tokens"
    users ||--o{ notifications : "receives"
    users ||--o{ feedback : "authors"
    users ||--o{ audit_logs : "acts in"

    provider_profiles ||--o{ food_batches : "publishes"
    food_batches ||--o{ batch_requests : "receives"
    food_batches ||--o{ allocations : "allocated via"
    food_batches ||--o{ optimization_runs : "solved by"

    taker_profiles ||--o{ batch_requests : "submits"
    taker_profiles ||--o{ allocations : "assigned"
    taker_profiles ||--o{ fairness_ledger : "tracks daily"

    batch_requests ||--o{ allocations : "fulfilled by"
    allocations ||--o{ feedback : "rated via"

    users {
        int id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    provider_profiles {
        int id PK
        int user_id FK
        varchar organization_name
        varchar provider_type
        float latitude
        float longitude
        geography location
        float quality_score
        int rating_count
        int completed_donations
        int total_meals_donated
        timestamptz updated_at
    }
    taker_profiles {
        int id PK
        int user_id FK
        varchar organization_name
        varchar taker_type
        float latitude
        float longitude
        geography location
        float service_radius_km
        int typical_beneficiaries
        int max_capacity_meals
        jsonb accepted_categories
        boolean accepts_veg
        boolean accepts_non_veg
        float reliability_score
        int completed_pickups
        int avoidable_failures
        boolean is_verified
        timestamptz updated_at
    }
    refresh_tokens {
        int id PK
        int user_id FK
        varchar jti UK
        varchar token_hash
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
    food_batches {
        int id PK
        int provider_id FK
        varchar title
        varchar category
        varchar dietary_type
        int total_quantity
        int remaining_quantity
        timestamptz prepared_at
        timestamptz pickup_end
        timestamptz request_window_ends_at
        geography pickup_location
        boolean safety_confirmed
        boolean auto_allocate_paused
        varchar status
        timestamptz updated_at
    }
    batch_requests {
        int id PK
        int batch_id FK
        int taker_id FK
        int requested_meals
        varchar urgency_level
        timestamptz needed_by
        varchar status
        timestamptz updated_at
    }
    allocations {
        int id PK
        int batch_id FK
        int request_id FK
        int taker_id FK
        int allocated_meals
        varchar pickup_code
        int otp_failed_attempts
        varchar status
        boolean is_manual_override
        float priority_score
        jsonb score_breakdown_json
        int collected_meals
        int distributed_meals
        timestamptz confirm_expires_at
        timestamptz updated_at
    }
    engine_config {
        int id PK
        int request_window_minutes
        int confirmation_ttl_minutes
        int handover_buffer_minutes
        float weight_urgency
        float weight_demand
        float weight_fairness
        float weight_travel
        float weight_quality
        float weight_reliability
        float split_penalty_k
        float logistics_weight_mu
        int min_pickup_base_meals
        int fairness_window_days
        float fairness_decay_half_life_days
        timestamptz updated_at
    }
    fairness_ledger {
        int id PK
        int taker_id FK
        date period_date
        int meals_requested
        int meals_offered
        int meals_confirmed
        int meals_received
        int meals_distributed
    }
    feedback {
        int id PK
        int allocation_id FK
        int author_id FK
        varchar target_role
        int freshness_rating
        int quality_rating
        int packaging_rating
        int accuracy_rating
        int punctuality_rating
        int communication_rating
        boolean quantity_matched
        boolean issue_reported
        timestamptz created_at
    }
    audit_logs {
        int id PK
        int actor_id FK
        varchar actor_email
        varchar action
        varchar target_type
        int target_id
        jsonb details_json
        timestamptz created_at
    }
    notifications {
        int id PK
        int user_id FK
        varchar title
        varchar type
        boolean is_read
        timestamptz created_at
    }
    optimization_runs {
        int id PK
        int batch_id FK
        varchar trigger_reason
        varchar solver_status
        varchar strategy_chosen
        int eligible_count
        int selected_count
        int total_allocated_meals
        numeric single_objective
        numeric multi_objective
        int runtime_ms
        jsonb config_snapshot_json
        jsonb input_snapshot_json
        timestamptz created_at
    }
```

---

## 2. Table Dictionary & Backend ORM Mapping

| Table | Owner | ORM Model (`backend/models/entities.py`) | Key Invariants |
| --- | --- | --- | --- |
| `users` | Person A | `User` | `UNIQUE(email)`, lowercase email `CHECK`, valid role `CHECK` |
| `provider_profiles` | Person A | `ProviderProfile` | `UNIQUE(user_id)`, `quality_score 0..100`, PostGIS `location` |
| `taker_profiles` | Person A | `TakerProfile` | `UNIQUE(user_id)`, positive capacity/radius, `JSONB` array check |
| `refresh_tokens` | Person A | *(new security table)* | `UNIQUE(jti)`, `expires_at > created_at`, partial active index |
| `food_batches` | Person A | `FoodBatch` | `0 <= remaining_quantity <= total_quantity`, `pickup_end > prepared_at`, PostGIS `pickup_location` |
| `batch_requests` | Person A | `BatchRequest` | `UNIQUE(batch_id, taker_id)`, `requested_meals > 0`, supports `partially_allocated` |
| `allocations` | Person A | `Allocation` | `allocated_meals > 0`, `collected <= allocated`, `distributed <= collected`, partial unique active index |
| `engine_config` | Person B | `EngineConfig` | Singleton `CHECK (id = 1)`, non-negative weights, positive sum |
| `fairness_ledger` | Person B | `FairnessLedger` | `UNIQUE(taker_id, period_date)`, atomic `ON CONFLICT DO UPDATE` |
| `feedback` | Person B | `Feedback` | `UNIQUE(allocation_id, author_id)`, `target_role IN ('provider','taker')`, `1..5` ratings |
| `audit_logs` | Person B | `AuditLog` | Append-only for `fairfood_app`, `JSONB` `details_json` |
| `notifications` | Person B | `Notification` | Partial unread index `(user_id, created_at DESC) WHERE is_read = FALSE` |
| `optimization_runs` | Person B | *(new telemetry table)* | Strategy/cardinality consistency `CHECK`, `runtime_ms >= 0`, `JSONB` snapshots |

---

## 3. Concurrency & Lock-Ordering Contract

To prevent PostgreSQL deadlocks and double-allocations:

1. **Strict lock order everywhere:**
   ```text
   food_batches  -->  allocations  -->  taker_profiles (ORDER BY id ASC)
   ```
   Never lock `allocations` before `food_batches` (always look up `batch_id` unlocked first, then lock parent → child).
2. **Keep network I/O & CP-SAT outside DB transactions:**
   - Read batch, requests, and fairness inputs → commit/release read snapshot.
   - Run OSRM routing HTTP calls and OR-Tools CP-SAT solver with **no open row locks**.
   - Open a short write transaction → lock `food_batches` + involved `taker_profiles` (`ORDER BY id ASC`) → revalidate `remaining_quantity` and `max_capacity_meals` → insert `allocations` + `optimization_runs` → commit.
3. **Multi-worker scheduler safety:**
   - Use `claim_due_open_batches` / `claim_expired_allocations` (`FOR UPDATE SKIP LOCKED`) from `database/functions/03_claim_and_locking.sql`.
4. **Atomic ledger writes:**
   - Replace `SELECT`-then-`INSERT` in `fairness.py` with `upsert_fairness_delta()` (`INSERT ... ON CONFLICT DO UPDATE`).

---

## 4. Row-Level Security (RLS) Session Contract

Because PgBouncer runs in `pool_mode = transaction`, FastAPI **must** set session variables using `SET LOCAL` inside each request transaction (never session-wide `SET`):

```sql
BEGIN;
SET LOCAL app.current_user_id = '42';
SET LOCAL app.current_role    = 'provider'; -- 'provider' | 'taker' | 'admin' | 'system'
-- execute queries as fairfood_app
COMMIT;
```

- `batch_requests` intentionally has **no** provider SELECT policy (protects competing NGO demand).
- `fairfood_analytics` has column-level exclusions preventing reads of `users.password_hash`, `allocations.pickup_code`, and `refresh_tokens`.

---

## 5. Step-by-Step Backend Wiring Checklist

1. **Start stack:**
   ```bash
   cp database/infra/.env.example database/infra/.env
   docker compose -f database/infra/docker-compose.yml up -d
   ```
2. **Run migrations directly against PostgreSQL port `5432` (never PgBouncer):**
   ```bash
   DATABASE_URL=postgresql+psycopg://fairfood_migrator:<pw>@127.0.0.1:5432/fairfood \
     alembic -c database/migrations/alembic.ini upgrade head
   ```
3. **Apply views, functions, roles, and tuning:**
   Run `database/functions/*.sql`, `database/views/*.sql`, `database/infra/02_roles_and_grants.sql`, and `database/infra/04_postgres_tuning.sql`.
4. **Point FastAPI at PostgreSQL (`psycopg[binary]>=3.2.0`):**
   - Set `DATABASE_URL=postgresql+psycopg://fairfood_app:<pw>@pgbouncer:6432/fairfood` (with `connect_args={"prepare_threshold": None}` if PgBouncer `< 1.21`).
   - Disable `Base.metadata.create_all()` in `backend/main.py` once Alembic manages schema.
   - Replace full-table Python scans in `admin_get_live()` with `v_admin_live_kpis`.
5. **Run database verification tests:**
   ```bash
   DATABASE_URL=postgresql+psycopg://fairfood_admin:<pw>@127.0.0.1:5432/fairfood \
     pytest database/tests/core/ database/tests/engine/ -v
   ```
