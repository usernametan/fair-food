# FAIR-FOOD Database Operations Makefile
# Owner: Person A (database/infra/)
# Run from repository root: make -f database/infra/Makefile <target>

COMPOSE_FILE := database/infra/docker-compose.yml
ALEMBIC_INI  := database/migrations/alembic.ini
DATABASE_URL ?= postgresql+psycopg://fairfood_admin:change-me-local-only@127.0.0.1:5432/fairfood
PSQL_URL     := $(subst postgresql+psycopg://,postgresql://,$(DATABASE_URL))

.PHONY: help up down restart logs status psql migrate downgrade apply-sql apply-all verify test

help:
	@echo "FAIR-FOOD Database targets:"
	@echo "  up         Start PostgreSQL 16 + PostGIS + Redis containers"
	@echo "  down       Stop containers (preserves named volumes)"
	@echo "  logs       Tail Postgres and Redis logs"
	@echo "  status     Show container health status"
	@echo "  psql       Open interactive psql session"
	@echo "  migrate    Run Alembic upgrade head directly on port 5432"
	@echo "  downgrade  Roll back one Alembic revision"
	@echo "  apply-sql  Apply core + engine SQL DDL, functions, views, roles, RLS, and tuning"
	@echo "  apply-all  Start stack, wait for health, apply SQL, and verify schema"
	@echo "  verify     Run 05_verify_schema.sql post-deploy integrity & security gate"
	@echo "  test       Run pytest suites in database/tests/"

up:
	docker compose -f $(COMPOSE_FILE) up -d

down:
	docker compose -f $(COMPOSE_FILE) down

restart: down up

logs:
	docker compose -f $(COMPOSE_FILE) logs -f

status:
	docker compose -f $(COMPOSE_FILE) ps

psql:
	psql "$(PSQL_URL)"

migrate:
	DATABASE_URL="$(DATABASE_URL)" alembic -c $(ALEMBIC_INI) upgrade head

downgrade:
	DATABASE_URL="$(DATABASE_URL)" alembic -c $(ALEMBIC_INI) downgrade -1

apply-sql:
	@for f in \
		database/infra/init/01_extensions.sql \
		database/schema/core/*.sql \
		database/schema/engine/*.sql \
		database/functions/*.sql \
		database/views/*.sql \
		database/infra/02_roles_and_grants.sql \
		database/infra/03_rls_policies.sql \
		database/infra/04_postgres_tuning.sql; do \
		if [ -f "$$f" ]; then \
			echo "Applying $$f..."; \
			psql "$(PSQL_URL)" -v ON_ERROR_STOP=1 -f "$$f"; \
		fi; \
	done

apply-all: up
	@echo "Waiting for PostgreSQL readiness..."
	@until docker compose -f $(COMPOSE_FILE) exec -T postgres pg_isready -q; do sleep 1; done
	$(MAKE) -f database/infra/Makefile apply-sql verify

verify:
	psql "$(PSQL_URL)" -v ON_ERROR_STOP=1 -f database/infra/05_verify_schema.sql

test:
	DATABASE_URL="$(DATABASE_URL)" pytest database/tests/core/ database/tests/engine/ -v
