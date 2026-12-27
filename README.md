# FAIR-FOOD

**Winter Hackathon '26 — Team Netrunners**

A surplus food redistribution platform that connects food providers (restaurants, hotels, canteens, caterers) with verified takers (NGOs, community kitchens, shelters) using a **hidden CP-SAT fairness optimization engine** instead of race-to-click claiming.

---

## 1. Problem Statement & Overview

Most food-donation platforms use **first-come, first-served** claiming, which rewards whichever organization refreshes fastest rather than who needs the meals most. Larger NGOs with dedicated staff end up capturing most of the surplus, while smaller shelters and community kitchens miss out and food still spoils in transit.

**FAIR-FOOD** replaces the race-to-click model with a time-boxed **request window**:
1. Providers publish a surplus batch with safety confirmation, pickup deadline, and geolocation.
2. Eligible takers submit requests while the window is open—with **no visibility** into competing requests or internal engine scores.
3. When the request window closes, the backend automatically runs its **OR-Tools CP-SAT optimizer** to match the batch fairly across one or multiple takers.
4. Selected takers confirm within a short TTL to unlock a one-time **pickup OTP**, verified at handover to complete the audit trail.

---

## 2. Core Features & Hidden CP-SAT Fairness Engine

- **Provider Portal (`/api/v1/provider`)** — Publish surplus batches with food-safety confirmation, track open request counts (without seeing applicant identities), verify pickup OTPs at handover (with brute-force lockout protection), report no-shows, and submit taker ratings.
- **Taker Portal (`/api/v1/taker`)** — Browse eligible live batches within service radius and dietary compatibility, submit meal requests with urgency levels, confirm or decline assigned allocations, reveal pickup OTPs only after confirmation, and rate food quality.
- **Hidden Fairness & Optimization Engine (`backend/service/`)**
  - **Hard Eligibility Filter (`eligibility.py`)** — Enforces verification status, active account, dietary compatibility, pickup capacity, service radius, and timing feasibility.
  - **6-Factor Priority Scoring (`scoring.py` & `fairness.py`)** — Scores candidates on urgency, demand, rolling exponentially decayed fairness share, travel/ETA, provider quality, and Bayesian-smoothed taker reliability.
  - **OR-Tools CP-SAT Optimizer (`optimizer.py`)** — Evaluates single-taker vs. multi-taker split allocations while penalizing excessive splits and logistics overhead.
  - **Automatic Rollover (`allocator.py` & `scheduler.py`)** — Background scheduler closes elapsed request windows, expires unconfirmed allocations, and automatically rolls released meals over to the next eligible requesters.
- **Admin Control Center (`/api/v1/admin`)** — Real-time KPIs, full batch/allocation transparency (including admin-only `priority_score` and `score_breakdown_json`), live `engine_config` tuning, pause/force-allocate controls, manual assignment/overrides/cancellations, user suspension toggles, and append-only `audit_logs`.
- **Realtime Updates (`/ws`)** — Privacy-safe WebSocket event broadcasts (`batch.created`, `request.created`, `batch.allocated`, `allocation.updated`, `engine_config.updated`) with an allowlisted payload schema.

---

## 3. Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Leaflet, Recharts, Lucide Icons |
| **Backend** | FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`, Argon2id (`argon2-cffi`), JWT (`PyJWT`) |
| **Optimization** | Google OR-Tools (`ortools` CP-SAT solver) |
| **ORM & Database** | SQLAlchemy 2.0, PostgreSQL 16 + PostGIS 3.4 (production), SQLite (zero-config local dev fallback) |
| **Migrations & Ops** | Alembic, Docker Compose, PgBouncer, Redis 7 (optional pub/sub) |
| **Testing** | `pytest`, `pytest-asyncio`, `httpx` |

---

## 4. Quick Start (Local Backend + Tests)

### Run the Backend API

```bash
cd backend
python -m venv .venv

# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# Linux / macOS
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # optional: defaults to local SQLite, auto-seed & scheduler enabled
uvicorn main:app --reload --port 8000
```

On startup with `SEED_DB=true` (the default), the backend automatically initializes tables, seeds the singleton `engine_config`, creates the demo accounts below with Argon2id hashes, and inserts two sample Bengaluru surplus food batches.

### Run the Test Suite

```bash
cd backend
pytest
```

The backend test suite covers **41 passing tests** across auth/RBAC, foundation, eligibility, scoring, CP-SAT optimization, provider/taker/admin API workflows, privacy boundaries, and full end-to-end lifecycle & rollover flows.

### Run the Frontend (Optional)

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:3000` (allowed by the default `CORS_ORIGINS` setting in `backend/config.py`).

### PostgreSQL / PostGIS Setup (Optional)

To run against the hardened PostgreSQL 16 + PostGIS 3.4 schema instead of local SQLite, configure `DATABASE_URL` in `backend/.env` (with `psycopg[binary]>=3.2.0`) and follow the SQL load order and Alembic migration guide in [`database/README.md`](database/README.md).

---

## 5. Pre-Seeded Demo Credentials

| Role | Email | Password | Organization |
| --- | --- | --- | --- |
| **Provider** | `hotel@fairfood.org` | `Provider123!` | Grand Horizon Hotel |
| **Provider** | `canteen@fairfood.org` | `Provider123!` | TechPark Central Canteen |
| **Taker** | `hope@fairfood.org` | `Taker123!` | Hope Community Kitchen |
| **Taker** | `shelter@fairfood.org` | `Taker123!` | Mercy Night Shelter |
| **Taker** | `care@fairfood.org` | `Taker123!` | Care & Share NGO |
| **Admin** | `admin@fairfood.org` | `AdminPass123!` | FAIR-FOOD Administrator |

> **Security Note:** These accounts are strictly for local development and hackathon demos. Override `JWT_SECRET_KEY` and disable/replace demo credentials before any public deployment.

---

## 6. Repository Structure & API Docs

```text
fair-food/
├── backend/                    # FastAPI service, ORM models, CP-SAT engine & tests
│   ├── main.py                 # App entrypoint, CORS, error handlers, router wiring, /health
│   ├── config.py               # Environment settings (DATABASE_URL, JWT, CORS, scheduler)
│   ├── database.py             # SQLAlchemy 2.0 engine, session factory, SQLite/PG helpers
│   ├── security.py             # Argon2id hashing, JWT access/refresh tokens, RBAC guards
│   ├── seed.py                 # Idempotent demo seeder (upgrades placeholder SQL hashes)
│   ├── requirements.txt        # Python dependencies
│   ├── controller/             # Route controllers (auth, provider, taker, admin, ws)
│   ├── dtos/                   # Pydantic v2 request/response schemas (role-isolated)
│   ├── models/                 # SQLAlchemy ORM entities & domain enums
│   ├── repo/                   # Repository layer (users, batches, allocations, engine)
│   ├── service/                # Business logic, eligibility, scoring, CP-SAT, scheduler, WS
│   ├── tests/                  # pytest suite (41 tests)
│   └── README.md               # Detailed backend architecture, privacy invariants & design guide
├── database/                   # PostgreSQL 16 + PostGIS 3.4 schema, functions, views & ops
│   ├── schema/                 # Core (01..04) & engine (01..06) DDL scripts
│   ├── functions/              # Fairness upsert/decay, locking & Bayesian recalculation
│   ├── views/                  # Admin KPIs, provider impact, fairness & reconciliation views
│   ├── migrations/             # Alembic migrations (0001..0003)
│   ├── seed/                   # SQL demo seed & simulation data generator
│   ├── infra/                  # Docker Compose, roles, RLS, PgBouncer & tuning configs
│   ├── ops/                    # Partitioning & maintenance SQL
│   ├── docs/                   # Schema dictionary & runbook
│   ├── tests/                  # Database contract & live PG tests
│   └── README.md               # Database load order & quick start
├── frontend/                   # Next.js 15 App Router web client
│   ├── src/
│   │   ├── app/                # Landing, /login/*, /register, /provider/*, /taker/*, /admin
│   │   ├── components/         # Navbar, LiveMap, Countdown, portal shells & helpers
│   │   └── lib/                # API client (JWT refresh), auth context, types, WS hook
│   ├── package.json            # Dependencies & dev/build scripts
│   ├── next.config.ts          # Next.js configuration
│   ├── tailwind.config.ts      # Tailwind CSS configuration
│   ├── Dockerfile              # Frontend container build
│   └── public/                 # Static assets
└── README.md                   # Project overview & quick start
```

### Interactive API Documentation

Once the backend server is running:
- **Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`
- **Health Check:** `http://localhost:8000/health`
- **Backend Architecture & Design Guide:** [`backend/README.md`](backend/README.md)
