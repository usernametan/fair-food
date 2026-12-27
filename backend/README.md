# FAIR-FOOD Backend

FastAPI + SQLAlchemy 2.0 + OR-Tools CP-SAT backend for the **FAIR-FOOD** surplus food allocation marketplace (Provider Portal, Taker Portal, and Admin Control Center).

## Architecture & Folder Layout

`backend/` is organised into 6 modular packages plus top-level entry and configuration modules:

```text
backend/
├── controller/                # Thin FastAPI & WebSocket routes only (no business logic)
│   ├── auth_controller.py
│   ├── provider_controller.py
│   ├── taker_controller.py
│   ├── admin_controller.py
│   └── ws_controller.py
├── dtos/                      # Role-isolated Pydantic v2 request/response schemas
│   ├── auth_dtos.py
│   ├── provider_dtos.py
│   ├── taker_dtos.py
│   └── admin_dtos.py
├── repo/                      # All SQLAlchemy 2.0 database queries
│   ├── user_repo.py
│   ├── batch_repo.py
│   ├── allocation_repo.py
│   └── engine_repo.py
├── models/                    # SQLAlchemy ORM models (11 tables) and domain enums
│   ├── enums.py
│   └── entities.py
├── service/                   # Modular portal services, realtime, scheduler & hidden engine
│   ├── provider_service.py    # Provider batch upload, OTP handover, no-show & ratings
│   ├── taker_service.py       # Eligibility-filtered feed, requests, confirm/decline & ratings
│   ├── admin_service.py       # Live KPIs, engine config, overrides, audit & user controls
│   ├── allocator.py           # End-to-end allocation orchestration & rollover engine
│   ├── eligibility.py         # Hard eligibility gates, request capping & min pickup size
│   ├── scoring.py             # 6-factor [0, 100] priority scoring engine
│   ├── optimizer.py           # Google OR-Tools CP-SAT single vs. multi-taker optimizer
│   ├── fairness.py            # Exponentially decayed rolling fairness & Bayesian ratings
│   ├── routing.py             # Haversine distance/ETA with optional OSRM integration
│   ├── scheduler.py           # Async background tick for window close & TTL expiry
│   ├── notifications.py       # In-app notification persistence + optional external hook
│   └── realtime.py            # Allowlist-sanitized WebSocket broadcast hub
├── tests/                     # Unit, API, RBAC, privacy boundary, scheduler & E2E suites
│   ├── conftest.py
│   ├── test_foundation.py
│   ├── test_auth_rbac.py
│   ├── test_eligibility.py
│   ├── test_scoring.py
│   ├── test_optimizer.py
│   ├── test_provider_api.py
│   ├── test_taker_api.py
│   ├── test_admin_api.py
│   ├── test_role_apis.py
│   └── test_end_to_end_flow.py
├── main.py                    # FastAPI entrypoint, CORS, exception handlers, lifespan
├── config.py                  # Validated pydantic-settings configuration (.env)
├── database.py                # SQLAlchemy 2.0 engine (SQLite WAL/FK + PostgreSQL row locks)
├── security.py                # Argon2id password hashing, PyJWT tokens, RBAC guards
├── seed.py                    # Idempotent demo seed (admin, providers, takers, batches)
├── requirements.txt
├── pytest.ini
└── .env.example
```

Tables are created automatically via SQLAlchemy `Base.metadata.create_all` on application startup.

---

## Setup

From the repository root:

```powershell
# 1. Create and activate a virtual environment (Python 3.12+)
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install backend dependencies
pip install -r backend\requirements.txt

# 3. Copy the example environment file and customize secrets if needed
Copy-Item backend\.env.example backend\.env
```

> `.env`, local `*.db` SQLite files, and `.venv/` are listed in `.gitignore`. Never commit secrets or local databases.

---

## Running the Server

From the `backend/` directory:

```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Once running:
- **Swagger UI**: http://127.0.0.1:8000/docs
- **ReDoc**: http://127.0.0.1:8000/redoc
- **Health check**: http://127.0.0.1:8000/health
- **WebSocket hub**: `ws://127.0.0.1:8000/ws`

On startup, `main.py` runs `init_db_tables()`, idempotently seeds demo data when `SEED_DB=true`, and starts the background `asyncio` scheduler loop (`service/scheduler.py`) when `RUN_SCHEDULER=true`.

---

## API Overview

| Group | Base Path | Key Endpoints |
|---|---|---|
| **Health & Realtime** | `/` | `GET /health`, `WS /ws` |
| **Authentication** | `/api/v1/auth` | `POST /register`, `POST /login` (role-isolated), `POST /refresh`, `GET /me` |
| **Provider Portal** | `/api/v1/provider` | `GET/POST /batches`, `POST /allocations/{id}/handover`, `POST /allocations/{id}/no-show`, `POST /allocations/{id}/feedback`, `GET /notifications` |
| **Taker Portal** | `/api/v1/taker` | `GET /feed`, `POST /batches/{id}/request`, `GET /my-activity`, `POST /allocations/{id}/confirm`, `POST /allocations/{id}/decline`, `POST /allocations/{id}/feedback`, `GET /notifications` |
| **Admin Control Center** | `/api/v1/admin` | `GET /live`, `GET/PUT /engine-config`, `POST /batches/{id}/toggle-pause`, `POST /batches/{id}/force-allocate`, `POST /batches/{id}/manual-assign`, `PATCH /allocations/{id}/override`, `POST /allocations/{id}/cancel`, `GET /audit-logs`, `GET /users`, `PATCH /users/{id}/toggle-active` |

---

## Demo Accounts (Seeded Automatically)

| Role | Email | Password | Organization |
|---|---|---|---|
| **Admin** | `admin@fairfood.org` | `AdminPass123!` | FAIR-FOOD Administrator |
| **Provider** | `hotel@fairfood.org` | `Provider123!` | Grand Horizon Hotel |
| **Provider** | `canteen@fairfood.org` | `Provider123!` | TechPark Central Canteen |
| **Taker** | `hope@fairfood.org` | `Taker123!` | Hope Community Kitchen (veg & non-veg, cap 80) |
| **Taker** | `shelter@fairfood.org` | `Taker123!` | Mercy Night Shelter (veg only, cap 60) |
| **Taker** | `care@fairfood.org` | `Taker123!` | Care & Share NGO (veg & non-veg, cap 100) |

Role isolation is enforced on `POST /api/v1/auth/login` via `expected_role` (`provider`, `taker`, or `admin`). Wrong-portal logins and `admin` self-registration on `POST /api/v1/auth/register` return `403 Forbidden`.

---

## Running Tests

From the `backend/` directory:

```powershell
pytest -v
```

Test suites in `backend/tests/`:
- `test_foundation.py` — config validation, schema creation & SQLite WAL/FK pragmas, unique constraints, repository queries, Haversine + OSRM fallback, WebSocket sanitization, notifications, idempotent seeding, and live scheduler loop.
- `test_auth_rbac.py` — Argon2id hashing, JWT access/refresh isolation, wrong-role `403` blocking, admin self-registration blocking, input validation, and account suspension.
- `test_eligibility.py` — hard eligibility gates (safety confirmation, active/verified taker, veg/non-veg/mixed dietary rules, zero capacity rejection, service radius, ETA window), over-request capping, and distance-scaled minimum pickup size.
- `test_scoring.py` — 6-factor `[0, 100]` clamping, exponentially decayed rolling fairness ledger, neutral newcomer priors (`50` fairness, `75` quality/reliability), and Bayesian rating updates.
- `test_optimizer.py` — OR-Tools CP-SAT single vs. multi-taker split comparison (low vs. high `K`), exact quantity conservation, `unallocated` fallback, and rollover mechanics.
- `test_provider_api.py` — provider batch validation, open-batch privacy (`request_count` only, no `pickup_code`), OTP handover verification + 5-attempt lockout (`429`), no-show rollover, and taker reliability feedback.
- `test_taker_api.py` — eligibility-filtered live feed, request submission + duplicate `409`, pre-confirmation OTP hiding, TTL confirmation & OTP reveal, penalty-free voluntary decline rollover, and provider quality feedback.
- `test_admin_api.py` — admin RBAC, live KPIs & solver metadata visibility, live engine config tuning, audit logs, user suspension/self-suspension guards, batch pause, force-allocate, manual-assign, override/reassignment, and penalty-free cancellation.
- `test_role_apis.py` — cross-portal RBAC isolation, zero engine score/weight/OTP leaks across REST & `/ws`, OTP brute-force lockout, and over-allocation conservation guards.
- `test_end_to_end_flow.py` — complete multi-portal lifecycle (window close → confirm → OTP handover → mutual Bayesian ratings), 3-hop decline/expiry/no-show rollover chain, and full admin control audit trail.

---

## Key Design Decisions & Privacy Invariants

1. **Zero engine score leaks**: `priority_score`, `score_breakdown_json`, `quality_score`, `reliability_score`, engine weights, `split_penalty_k`, `logistics_weight_mu`, and solver metadata are excluded from all Auth, Provider, and Taker DTOs (`dtos/auth_dtos.py`, `dtos/provider_dtos.py`, `dtos/taker_dtos.py`) and filtered out of `/ws` broadcasts via a strict allowlist (`batch_id`, `allocation_id`, `status`, `request_count`).
2. **Strict OTP & requester privacy**: While a batch is `open`, providers see only `request_count` (never competing taker identities). Providers never receive `pickup_code` from any API; takers see `pickup_code` only after confirming (`status in (confirmed, collected)`).
3. **OTP brute-force protection**: Handover verification uses constant-time comparison and tracks `otp_failed_attempts`. Wrong codes return `400 Bad Request` until `MAX_OTP_ATTEMPTS` (default `5`) is reached, locking the allocation with `429 Too Many Requests` and auditing `allocation.otp_locked`.
4. **Oversized requests are capped, not rejected**: Requests exceeding remaining taker capacity (`max_capacity_meals - currently_reserved_meals`) or `batch.remaining_quantity` are capped to `min(requested_meals, remaining_capacity, remaining_quantity)` as long as both are positive.
5. **Distance-scaled minimum pickup**: Computed as `min(min_pickup_base_meals + round(distance_km), remaining_capacity, remaining_quantity, cap_meals)` (minimum `1` when `cap_meals >= 1`), keeping CP-SAT bounds feasible.
6. **CP-SAT integer scaling & diminishing returns**: Marginal utility per meal is normalized by `remaining_quantity` across 3 diminishing buckets (`40% @ 1.30x`, `35% @ 1.00x`, `25% @ 0.70x`) with up to `+25%` fairness-debt boost for underserved takers, comparing Scenario A (single taker) vs. Scenario B (multi-taker with split penalty `K` and logistics weight `mu`).
7. **Fair penalties & Bayesian smoothing**: Voluntary declines and admin cancellations set `avoidable_taker_failure=False` so takers are not unfairly penalized; confirmation TTL expiries and provider-flagged avoidable no-shows update `avoidable_failures`. Provider quality and taker reliability use Bayesian smoothing anchored at `75.0` (prior strength `3.0`).
8. **PostgreSQL readiness**: `database.py` provides `UTCDateTime` (consistent timezone-aware UTC across SQLite and PostgreSQL) and `with_row_lock()` (`SELECT ... FOR UPDATE` on PostgreSQL).

---

## Development Note

Core backend architecture and optimization logic were prototyped in parallel during the hackathon and incrementally integrated, modularized (splitting portal services into `provider_service.py`, `taker_service.py`, and `admin_service.py`), hardened, and verified milestone-by-milestone into this repository.
