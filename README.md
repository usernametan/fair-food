# FAIR-FOOD

Fair surplus food allocation marketplace designed to connect food providers (restaurants, hotels, canteens, caterers) with verified takers (NGOs, community kitchens, shelters) using a hidden CP-SAT optimization engine.

## Tech Stack

- **API Framework:** FastAPI & Uvicorn
- **Database & ORM:** SQLAlchemy 2.0 (SQLite default for local development, PostgreSQL-ready)
- **Validation & Settings:** Pydantic v2 & `pydantic-settings`
- **Authentication & Security:** Argon2id password hashing (`argon2-cffi`) and JWT access/refresh tokens (`PyJWT`)
- **Optimization Engine:** Google OR-Tools (`ortools`)
- **Testing:** `pytest`, `pytest-asyncio`, and `httpx`

## Project Structure

```text
fair-food/
└── backend/
    ├── config.py              # Environment configuration via pydantic-settings
    ├── database.py            # SQLAlchemy engine, session management, and table init
    ├── main.py                # FastAPI app entrypoint, CORS, exception handlers, /health
    ├── security.py            # Argon2id hashing, JWT issuance/verification, RBAC dependencies
    ├── requirements.txt       # Python dependencies
    ├── .env.example           # Example environment variables
    ├── pytest.ini             # Pytest configuration
    ├── controller/            # FastAPI routers (currently auth_controller.py)
    ├── dtos/                  # Pydantic request/response schemas
    ├── models/                # SQLAlchemy ORM entities and domain enums
    ├── repo/                  # Repository layer (users, batches, allocations, engine)
    └── tests/                 # Foundation and auth/RBAC test suites
```

## Domain Model Overview

- **User Roles:** `provider`, `taker`, `admin`
- **Provider Types:** `restaurant`, `hotel`, `canteen`, `caterer`
- **Taker Types:** `ngo`, `community_kitchen`, `shelter`
- **Dietary & Urgency Classification:** `veg` / `non_veg` / `mixed` and `immediate` / `soon` / `flexible`
- **Lifecycle Statuses:**
  - **Batch:** `open`, `partially_allocated`, `allocated`, `completed`, `unallocated`, `expired`, `cancelled`
  - **Request:** `pending`, `allocated`, `not_selected`, `withdrawn`
  - **Allocation:** `awaiting_confirmation`, `confirmed`, `declined`, `expired`, `collected`, `no_show`, `cancelled`

## Local Setup & Running

1. Navigate to the backend directory and install dependencies:

   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell: .venv\Scripts\Activate.ps1
   # Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. Configure environment variables (optional for local SQLite defaults):

   ```bash
   cp .env.example .env
   ```

   Update `JWT_SECRET_KEY` and `DATABASE_URL` in `.env` as needed.

3. Start the API server:

   ```bash
   uvicorn main:app --reload
   ```

   The interactive OpenAPI docs will be available at `http://localhost:8000/docs`.

## Implemented API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health check (`{"status": "ok"}`) |
| `POST` | `/api/v1/auth/register` | Register a new provider, taker, or admin account |
| `POST` | `/api/v1/auth/login` | Authenticate credentials and issue access & refresh tokens |
| `POST` | `/api/v1/auth/refresh` | Exchange a valid refresh token for a new token pair |
| `GET` | `/api/v1/auth/me` | Retrieve the authenticated user's profile |

## Running Tests

Run the backend test suite from the `backend/` directory:

```bash
cd backend
pytest
```
