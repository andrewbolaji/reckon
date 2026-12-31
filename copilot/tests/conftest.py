"""Test fixtures for copilot tests."""

import os
import pytest
import psycopg2

MARTS = ("marts.mart_call_funnel", "marts.mart_revenue", "marts.mart_jobs")


def _pg_available():
    """Check if the test Postgres instance is reachable."""
    try:
        conn = psycopg2.connect(
            host=os.getenv("POSTGRES_HOST", "localhost"),
            port=os.getenv("POSTGRES_PORT", "5432"),
            dbname=os.getenv("POSTGRES_DB", "reckon"),
            user=os.getenv("POSTGRES_USER", "reckon"),
            password=os.getenv("POSTGRES_PASSWORD", "reckon_dev"),
        )
        conn.close()
        return True
    except Exception:
        return False


requires_db = pytest.mark.skipif(
    not _pg_available(),
    reason="Postgres not available (docker compose not running)",
)


@pytest.fixture
def admin_conn():
    """Full-privilege Postgres connection for test setup and freshness checks."""
    conn = psycopg2.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB", "reckon"),
        user=os.getenv("POSTGRES_USER", "reckon"),
        password=os.getenv("POSTGRES_PASSWORD", "reckon_dev"),
    )
    yield conn
    conn.close()


@pytest.fixture
def reader_conn():
    """Read-only reckon_reader connection restricted to marts schema."""
    conn = psycopg2.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB", "reckon"),
        user=os.getenv("COPILOT_DB_USER", "reckon_reader"),
        password=os.getenv("COPILOT_DB_PASSWORD", "reckon_reader_dev"),
    )
    conn.autocommit = False
    cur = conn.cursor()
    cur.execute("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY")
    conn.commit()
    cur.close()
    yield conn
    conn.close()


def _set_age(conn, hours):
    """Age every mart inside this connection's open transaction, never committed."""
    with conn.cursor() as cur:
        for table in MARTS:
            cur.execute(f"UPDATE {table} SET _loaded_at = now() - interval '{hours} hours'")


@pytest.fixture
def force_stale(admin_conn):
    _set_age(admin_conn, 50)


@pytest.fixture
def force_warn(admin_conn):
    _set_age(admin_conn, 30)
