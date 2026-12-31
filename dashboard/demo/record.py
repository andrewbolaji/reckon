"""Record what the demo page shows, by running the real API and copilot tools.

Needs a loaded local warehouse (`make local`). From the repo root, in its own venv:

    pip install -r api/requirements.txt httpx
    python dashboard/demo/record.py

It changes _loaded_at to replay each data age, in one transaction that is never
committed, so the warehouse keeps its real load times even if this fails.
"""

import json
import os
import sys
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "api")]
os.environ.setdefault("POSTGRES_HOST", "localhost")  # the API defaults to "warehouse"

from fastapi.testclient import TestClient  # noqa: E402

import main as api  # noqa: E402
from copilot import tools  # noqa: E402
from copilot.db import get_conn, query  # noqa: E402

AGES = [2, 30, 50]
API_PATHS = ("call-funnel/summary", "call-funnel", "revenue", "revenue/by-service")

QUESTIONS = {
    "service": (tools.tool_revenue_summary, {"group_by": "service"}),
    "booking": (tools.tool_call_funnel, {}),
    "jobs": (tools.tool_job_completion, {}),
    "drop": (tools.tool_query_marts, {"sql": "DROP TABLE marts.mart_revenue"}),
    "raw": (tools.tool_query_marts, {"sql": "SELECT * FROM raw.stripe_payments"}),
    # The table has exactly 100 rows, so only a join can show the cap working.
    "rows": (
        tools.tool_query_marts,
        {
            "sql": "SELECT b.payment_date, b.service_description, b.revenue_dollars "
            "FROM marts.mart_revenue a "
            "CROSS JOIN marts.mart_revenue b LIMIT 5000"
        },
    ),
}


def set_age(admin, hours: int) -> None:
    with admin.cursor() as cur:
        for _, table in api.FRESHNESS_SOURCES:
            cur.execute(
                f"UPDATE {table} SET _loaded_at = now() - make_interval(hours => %s)",
                (hours,),
            )


def main() -> None:
    client = TestClient(api.app)
    admin, reader = get_conn(read_only=False), get_conn()
    # Only this connection sees the changed ages, so the API has to use it too.
    api.query = partial(query, admin)
    out = {
        "api": {path: client.get(f"/api/{path}").json() for path in API_PATHS},
        "ages": {},
    }
    for age in AGES:
        set_age(admin, age)
        replies = {}
        for key, (tool, args) in QUESTIONS.items():
            replies[key] = {
                "tool": tool.__name__.removeprefix("tool_"),
                "input": args,
                "reply": tool(admin, reader, **args),
            }
        out["ages"][age] = {
            "freshness": client.get("/api/freshness").json(),
            "replies": replies,
        }
    admin.rollback()

    target = Path(__file__).with_name("recorded.json")
    target.write_text(json.dumps(out, indent=1, default=str) + "\n")
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
