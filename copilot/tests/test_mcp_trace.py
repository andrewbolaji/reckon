"""A refused question must show up as an error in a trace.

MCP reports a failed tool call inside a successful response, so HTTP monitoring
sees 200 OK either way. These tests send real requests to the real server object
over in-process HTTP and read the spans it emits. Reckon itself runs over stdio;
HTTP is used here because that is where the failure hides.
"""

import json
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import pytest
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from starlette.testclient import TestClient

from copilot import server, trust_gate

TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736"
PARENT_ID = "00f067aa0ba902b7"
TRACEPARENT = f"00-{TRACE_ID}-{PARENT_ID}-01"


@pytest.fixture(scope="module")
def exporter():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    trace.set_tracer_provider(provider)
    return exporter


@pytest.fixture
def warehouse(monkeypatch):
    """Replace the database with one whose last load was `hours` ago."""
    def _age(hours):
        loaded = datetime.now(timezone.utc) - timedelta(hours=hours)
        monkeypatch.setattr(trust_gate, "query", lambda *_: [{"last_loaded": loaded}])
        monkeypatch.setattr(server, "get_conn", lambda **_: MagicMock())
    return _age


def call(exporter, tool, arguments):
    """POST one tools/call. Returns (http_status, result, server_span)."""
    app = server.server.streamable_http_app(json_response=True, stateless_http=True)
    exporter.clear()
    with TestClient(app, base_url="http://localhost:8000") as client:
        response = client.post(
            "/mcp",
            headers={"Accept": "application/json, text/event-stream"},
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "method": "tools/call",
                "params": {
                    "name": tool,
                    "arguments": arguments,
                    "_meta": {"traceparent": TRACEPARENT},
                },
            },
        )
    spans = [s for s in exporter.get_finished_spans() if s.name == f"tools/call {tool}"]
    assert len(spans) == 1
    return response.status_code, response.json()["result"], spans[0]


@pytest.mark.parametrize("hours, tool, arguments, reason", [
    (50, "revenue_summary", {}, "data_stale"),
    (1, "query_marts", {"sql": "DROP TABLE marts.mart_revenue"}, "query_rejected"),
])
def test_refusal_is_200_on_the_wire_and_an_error_in_the_trace(
    exporter, warehouse, hours, tool, arguments, reason
):
    warehouse(hours)
    status, result, span = call(exporter, tool, arguments)

    assert status == 200
    assert result["isError"] is True
    assert json.loads(result["content"][0]["text"])["error"] == reason

    assert span.status.status_code is trace.StatusCode.ERROR
    assert span.attributes["error.type"] == "tool_error"


def test_span_joins_the_callers_trace(exporter, warehouse):
    warehouse(50)
    _, _, span = call(exporter, "revenue_summary", {})
    assert format(span.context.trace_id, "032x") == TRACE_ID
    assert format(span.parent.span_id, "016x") == PARENT_ID


def test_a_good_answer_is_not_an_error(exporter, warehouse):
    warehouse(1)
    status, result, span = call(exporter, "describe_schema", {})
    assert status == 200
    assert result["isError"] is False
    assert span.status.status_code is not trace.StatusCode.ERROR
    assert "error.type" not in span.attributes
