# Michael: instructions for Claude Code

Michael is an internal Australian legal research and drafting assistant for a
single user (Ali). Not published, not multi-tenant. Correctness and
traceability beat speed and scale. **Michael is not a lawyer**: every output
ends with OPEN ITEMS, VERIFY BEFORE USE and a notice that an admitted
Australian practitioner must review it. Read `README.md` for the full
architecture and `.orca/PRODUCTION-READY.md` for the exit criteria.

## Architecture (short)

- **Hermes** (`hermes/`) is the only orchestrator. Everything in `src/michael/`
  is a tool Hermes calls over MCP (`mcp_server.py`): `classify_request`,
  `search_provisions`, `draft_document`, `validate_output`. No second agent
  framework.
- `draft_document` calls `verify_draft` in code on every draft (judge in a
  different model family, fails closed). The agent cannot ask for an
  unverified draft.
- Answering path connects to Postgres/pgvector as `michael_ro` (SELECT only,
  `default_transaction_read_only = on`). Ingestion is a separate tool group
  with its own role.
- `src/michael/gate/` is `michael-gate`, the public front door (auth, rate
  limiting, sign-in UI, WebSocket relay); `web/` is the page it serves.
- Retrieval is BM25 + vector; `domains.yaml` routes, `templates/` hold
  drafting templates with explicit `[MISSING:]` placeholders; `elements.yaml`
  holds element definitions.
- Deployed on Railway (`mla-production.up.railway.app`), services include
  `michael-hermes` and `michael-gate`. Operator notes: `.orca/RAILWAY.md`.

## Commands

```bash
uv sync --extra mcp --extra gate --group dev
uv run ruff check . && uv run ruff format --check src tests bench calibration
uv run mypy src tests
uv run pytest -q                      # unit/acceptance
docker compose up -d && uv run pytest -m "integration and not network" -rs
node --test web/                      # web rendering tests
uv run michael migrate --status       # migrations: db/migrations/
```

CI (`.github/workflows/ci.yml`) runs mypy, pytest, integration (skips are
failures), ruff check and ruff format --check. A change is not done until
all of these pass locally or the reason one cannot run is stated.

## Safety invariants (never weaken)

These are the project's reason for existing (`.orca/PRODUCTION-READY.md` B1-B9):

1. The answering agent holds exactly the four MCP tools above and no write tool.
2. The answering path cannot write to the database (`michael_ro`).
3. Fetching is limited to the host allowlist (`sources.py`), on every redirect
   hop. No config key widens it.
4. Empty retrieval returns `covered: false` / NOT COVERED, never a guess.
5. Drafting never invents a fact; unsupplied values become `[MISSING: ...]`.
6. Never certify a clause as lawful or unlawful in either direction.
7. Every output carries the three closing blocks.
8. No secret in the repo, image or page source. `.env` is git-ignored.

A fix that touches shared ground must say what it made newly *reachable*.
Past fixes introduced regressions (monotonic floor, apparatus span,
pinpoint collisions); look for the next one.

## Standing rules

- **`MICHAEL.md` is owner-only.** Draft a needed prompt change as a diff in
  your reply; never apply it. A hook blocks edits.
- **Production is read-only.** Use `.orca/ro.sh`. No `railway up/redeploy/
  variables set/ssh`, no production ingestion, no migrations against
  production without Ali's explicit OK. Hooks block the obvious ones.
- Importing legislation is an operator action: prove the path locally first,
  production ingest is Ali's.
- Never read, print or commit `.env`. Only placeholders in `.env.example`.
- Client data: never put real client facts into fixtures, logs, commit
  messages, PR text or test output. Use invented facts. See
  `docs/decisions/model-for-client-data.md` before changing model routing.
- AI features: `AGENTS.md` requires the TypeSafe/Jev skill and current docs
  before building or modifying AI-powered integrations. Keep deterministic
  logic in plain code and API credentials server-side.
- Measure, do not assert. Report the command and its output. A check you
  could not run is "unverified", not "passed". A green first attempt gets a
  look at *why* it passed.
- Python 3.13, ruff line length 100, mypy strict. Add a dependency only with
  a reason. Schema changes go through `db/migrations/`, never an edit to an
  existing table in `schema.py` alone.
- Branches: `claude/<topic>`. Open a **draft PR**. Never push to `main`.
  Ali approves and merges. Never disable or skip a test to get green.

## The development team

Subagents live in `.claude/agents/`. Subagents cannot spawn subagents, so the
**main session acts as tech lead** and delegates to them. Use `/feature <ask>`
to run the full flow.

| Agent | Owns |
|---|---|
| `tech-lead` | Planning and final sign-off against the exit criteria |
| `backend-dev` | `src/michael/`, `db/`, `templates/`, `domains.yaml`, `elements.yaml`, `bench/`, `calibration/` |
| `frontend-dev` | `web/`, and the gate's sign-in UI |
| `qa-engineer` | `tests/`, CI, scenarios; writes tests and runs the full gate |
| `reviewer-security` | Read-only review of every diff; privacy, safety invariants, secrets |
| `devops` | `Dockerfile`s, `docker-compose.yml`, `hermes/`, `gate/`, Railway (read-only) |

Flow per feature: **plan** (tech-lead) -> **build** (backend/frontend/devops,
one owner per file) -> **test** (qa-engineer) -> **review**
(reviewer-security; a blocking finding sends it back to build) -> **PR** for
Ali. Independent builders may run in parallel only when they own disjoint
files. The older `.orca/` loop (ORCHESTRATOR/WORKER/AUDITOR) is Ali's
standalone framework; its rules above carry over, and `.orca/TEAM.md`
stays authoritative for that loop.

## Watching the team work (agent teams)

`/feature` runs the roles as ordinary subagents inside one session. To see
them working side by side, use Claude Code's experimental **agent teams**
(`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` is set in `.claude/settings.json`).
It needs a local interactive session, not the web or cloud:

```bash
brew install tmux                 # or: apt install tmux
tmux new -s michael
claude --teammate-mode tmux       # or set "teammateMode": "auto" in ~/.claude/settings.json
```

Then run `/team <request>`. The lead (this session) plans and signs off, and
each teammate, using the matching `.claude/agents/` definition, gets its own
tmux pane. Without tmux or iTerm2, teammates run in-process: Up/Down selects
one in the agent panel, Enter opens it, Esc returns, `x` stops it, Ctrl+T
shows the task list. Teammates cost tokens individually, so spawn only the
roles a task needs. Safety hooks and the rules above apply to teammates too.
