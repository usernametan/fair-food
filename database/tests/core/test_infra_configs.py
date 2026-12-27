"""Static validation tests for FAIR-FOOD database infrastructure configs.

Owner: Person A (database/tests/core/)
Ensures compose files, PgBouncer, pgBackRest, tuning snippets, Makefile,
verification gate, and monitoring SQL stay syntactically valid and secret-free.
"""

from __future__ import annotations

import configparser
from pathlib import Path
import re

INFRA_DIR = Path(__file__).resolve().parents[2] / "infra"


def _load_compose_yaml(path: Path) -> dict:
    import yaml

    class ComposeLoader(yaml.SafeLoader):
        pass

    ComposeLoader.add_constructor("!reset", lambda loader, node: loader.construct_sequence(node))
    return yaml.load(path.read_text(encoding="utf-8"), Loader=ComposeLoader)


def test_compose_dev_and_prod_services() -> None:
    dev = _load_compose_yaml(INFRA_DIR / "docker-compose.yml")
    assert {"postgres", "redis"}.issubset(dev["services"])
    assert "postgis/postgis:16" in dev["services"]["postgres"]["image"]
    assert "healthcheck" in dev["services"]["postgres"]
    assert "healthcheck" in dev["services"]["redis"]

    prod = _load_compose_yaml(INFRA_DIR / "docker-compose.prod.yml")
    assert {"postgres", "postgres-replica", "pgbouncer", "redis"}.issubset(prod["services"])
    assert prod["networks"]["fairfood_db_net"]["internal"] is True


def test_pgbouncer_transaction_pooling_config() -> None:
    cfg = configparser.ConfigParser(comment_prefixes=(";", "#"), delimiters=("=",))
    cfg.read(INFRA_DIR / "pgbouncer" / "pgbouncer.ini", encoding="utf-8")
    assert cfg["pgbouncer"]["pool_mode"] == "transaction"
    assert cfg["pgbouncer"]["auth_type"] == "scram-sha-256"
    assert int(cfg["pgbouncer"]["max_prepared_statements"]) >= 0
    assert int(cfg["pgbouncer"]["query_timeout"]) > 0
    assert "fairfood" in cfg["databases"]


def test_pgbackrest_template_has_pitr_and_no_embedded_keys() -> None:
    text = (INFRA_DIR / "pgbackrest.conf.example").read_text(encoding="utf-8")
    cfg = configparser.ConfigParser(comment_prefixes=("#",), delimiters=("=",))
    cfg.read_string(text)
    assert "global" in cfg and "fairfood-prod" in cfg
    assert int(cfg["global"]["repo1-retention-full"]) >= 2
    assert cfg["global"]["repo1-cipher-type"] == "aes-256-cbc"
    assert not re.search(r"repo1-s3-key\s*=", text)
    assert not re.search(r"cipher-pass\s*=", text)


def test_postgres_tuning_snippet_essentials() -> None:
    text = (INFRA_DIR / "postgresql.conf.snippet").read_text(encoding="utf-8")
    for key in (
        "shared_buffers",
        "wal_level = replica",
        "shared_preload_libraries = 'pg_stat_statements'",
        "log_lock_waits = on",
        "deadlock_timeout = 1s",
        "timezone = 'UTC'",
    ):
        assert key in text, f"Missing setting in postgresql.conf.snippet: {key}"


def test_makefile_targets_and_tab_indentation() -> None:
    text = (INFRA_DIR / "Makefile").read_text(encoding="utf-8")
    for target in ("up:", "down:", "migrate:", "apply-sql:", "apply-all:", "verify:", "test:"):
        assert target in text, f"Missing Makefile target: {target}"
    for lineno, line in enumerate(text.splitlines(), 1):
        if line.startswith("    ") and not line.startswith("#"):
            raise AssertionError(f"Makefile line {lineno} uses spaces instead of tab")


def test_infra_sql_scripts_balanced_and_secret_free() -> None:
    for name in (
        "init/01_extensions.sql",
        "02_roles_and_grants.sql",
        "03_rls_policies.sql",
        "04_postgres_tuning.sql",
        "05_verify_schema.sql",
        "06_monitoring_queries.sql",
        "07_replica_replication_setup.sql",
    ):
        sql = (INFRA_DIR / name).read_text(encoding="utf-8")
        assert sql.count("$$") % 2 == 0, f"Unbalanced $$ in {name}"
        assert sql.count("(") == sql.count(")"), f"Unbalanced parens in {name}"
        assert not re.search(r"PASSWORD\s+'(?!<)[^']{4,}'", sql, re.IGNORECASE), (
            f"Possible hardcoded password in {name}"
        )
