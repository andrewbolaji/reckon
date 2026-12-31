# Reckon

[![CI](https://github.com/andrewbolaji/reckon/actions/workflows/ci.yml/badge.svg)](https://github.com/andrewbolaji/reckon/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A data platform for a small service business. It joins calls, payments and jobs in one warehouse, then answers plain-English questions and shows the SQL behind each answer.

[Operations guide](docs/GUIDE.md) · [Decisions](docs/DECISIONS.md) · [Handbook](docs/HANDBOOK.md) · [Case study](https://andrewbolaji.com/work#reckon)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/dashboard-dark.png">
  <img src="docs/img/dashboard-light.png" alt="Reckon dashboard with call funnel and revenue charts">
</picture>

## Problem

A service business keeps its calls in one tool, its payments in another and its jobs in a third. A simple question, such as "which service makes the most money?", means exporting three files.

An AI assistant on top can make that worse. If last night's load failed, it still answers, with old numbers and full confidence. Reckon checks the age of the data before every answer and refuses when it is more than 48 hours old.

## Architecture

```mermaid
flowchart LR
    subgraph Sources
        A[Call records]
        B[Payments]
        C[Service jobs<br/>MongoDB]
    end
    A --> I[Python<br/>extractors]
    B --> I
    C --> I
    I --> L[(Data lake<br/>local or S3)]
    L --> W[(Warehouse<br/>Postgres or Redshift)]
    W --> D[dbt models<br/>and tests]
    D --> Q[(Marts)]
    Q --> API[FastAPI] --> UI[React dashboard]
    Q --> MB[Metabase]
    Q --> G{Fresh and<br/>read-only?}
    G -->|yes| MCP[MCP server] --> AI[Claude]
    G -->|no| X[Refuses, and<br/>says why]
    O[Dagster<br/>schedule and retries] -.-> I
    O -.-> D

    classDef guard fill:#c4245a,stroke:#8f1a41,color:#fff
    class D,G guard
```

A failed dbt test stops the tables that depend on it. The dashboard keeps the last good numbers and shows their real age.

**Data and hosting.** Calls and payments are generated sample data, and jobs come from a seeded database, so there are no real customers here. Everything runs locally with Docker. The AWS setup (EKS, Redshift Serverless, S3) is written in Terraform and Helm and is not deployed now. It last ran on a test cluster in July 2026, and the deploy path has been hardened since then without a new cloud run.

## Key trade-offs

| Decision | Why | What it costs |
|---|---|---|
| Refuse stale data after 48 hours, warn after 24 | A confident wrong number is worse than no number | The assistant goes quiet when the pipeline breaks |
| The database role is the real boundary | The assistant's login can only read the finished tables, whatever SQL the model writes | A second login to manage. The SQL checker in front of it is pattern matching, so it is only a second layer |
| Load every raw column as text, set types in dbt | One loader works for both Postgres and Redshift | A bad value shows up one step later, in dbt |
| Reload a day by deleting it, then inserting it | A missed week can be rerun with one command and no duplicates | A crash between the two steps leaves that day empty until the next run |
| Dagster locally, a plain CronJob on Kubernetes | Local runs get history and alerts. The cluster has less to operate | The cluster loses run history, so alerts there rely on a missing success signal |
| No public address for any service | The API has no login, so publishing it would publish the warehouse | You reach it by port forwarding until login and TLS exist |

## Verified test command

Needs Python 3.12 and Node 24. No Docker, no database and no API key.

```bash
git clone https://github.com/andrewbolaji/reckon.git && cd reckon
python3.12 -m venv .venv
.venv/bin/pip install -r ingest/requirements-dev.txt -r copilot/requirements.txt
make test
.venv/bin/python -m pytest -q copilot/tests/test_security.py::TestSqlInjection \
  copilot/tests/test_trust_gate.py::TestSqlValidation \
  copilot/tests/test_trust_gate.py::TestRowCap \
  copilot/tests/test_tools.py::TestDescribeSchema
(cd dashboard && npm ci && npx vitest run)
```

| Check | Last result, 30 December 2026 |
|---|---|
| Extractors and loader | 49 passed |
| Assistant safety rules | 31 passed |
| API (own environment, `api/requirements.txt`) | 7 passed |
| Dashboard | 17 passed |

CI also loads the Dagster project, builds and starts all three images, validates Terraform and Helm, and checks that a missing data load raises an alert.

To run the whole platform with sample data:

```bash
cp .env.example .env
docker compose up --build    # dashboard on http://localhost:5173
```

## Read next

| Document | What it answers |
|---|---|
| [docs/GUIDE.md](docs/GUIDE.md) | Running it, real assistant transcripts, security model, orchestration, monitoring and AWS steps |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Why each part was chosen |
| [docs/HANDBOOK.md](docs/HANDBOOK.md) | A plain-language tour of every part |

Built by [Andrew Bolaji](https://andrewbolaji.com). MIT license.
