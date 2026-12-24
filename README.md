# AI Level-3 QA — Playwright + Agentic RCA (Automation Exercise)

Production-style Playwright/TypeScript automation for https://automationexercise.com with risk-based scenarios, isolated fixtures, CI on schedule/PR, and an evidence-based, human-reviewed RCA agent.

## Quick start
```bash
# Node.js 20+ (22 LTS recommended)
npm ci
npx playwright install --with-deps chromium
npm run check          # type-check + lint (policy: no sleeps, no force clicks)
npm test               # full suite
npm run rca            # build RCA report from the last run
npm run report         # open HTML report
```
Optional AI RCA locally (PowerShell: `$env:AI_API_KEY="..."`):
```bash
export AI_PROVIDER=anthropic AI_MODEL=<approved-model> AI_API_KEY=<key>
npm run rca
```
Without a key the RCA runs in deterministic mode and still produces JSON + Markdown.

## Commands
| Command | What it does |
|---|---|
| `npm test` | All projects (rca-unit, api, ui+integration; fault-injection tests skip unless enabled) |
| `npm run test:ui` / `test:api` | One layer |
| `npm run test:smoke` | `@smoke` subset |
| `npm run test:p0` | All P0 scenarios |
| `npm run test:rca-unit` | Offline unit tests for the RCA classifier |
| `npm run smoke:x3` | Three consecutive smoke runs → `reports/stability/summary.json` |
| `npm run fi:02` / `fi:03` | Network / timing fault injection (expected to fail) |
| `bash tools/fault-injection/fi-01-create-branch.sh` | Create FI-01 script-fault branch |
| `npm run rca` | `rca:collect` + `rca:analyze` |
| `npm run check` | `tsc --noEmit` + ESLint |

## Tags
`@AE-xx` scenario id · `@P0/@P1/@P2` risk · `@smoke` · `@negative` / `@edge` · `@api` · `@flagship` · `@fault-injection`.
Example: `npx playwright test --grep "@P0.*@negative"`.

## Layout
```
.github/workflows/playwright.yml  CI: 05:00 PKT daily, PR, manual; RCA always runs
config/env.ts                      non-secret settings
src/api/                           typed API client + zod schemas
src/pages/                         page objects
src/fixtures/test.ts               unique users, API setup/cleanup, evidence capture
src/data/                          typed test data (dummy only)
src/utils/                         money parsing, sanitising, logging, assertions
tests/ui | api | integration      24 catalogue scenarios (37 tests)
tests/fault-injection/             FI-02, FI-03
tools/rca/                         collect, classify, ai, analyze, schema, unit tests
tools/stability/                   3x smoke runner
skills/  agents/                   skill contracts and orchestrator
docs/                              strategy, traceability, architecture, AI policy, FI, scorecard, logs
```

## CI
- `schedule: '0 0 * * *'` = 05:00 Asia/Karachi (UTC+5, no DST). Scheduled runs only fire from the **default branch**.
- PR runs get **no secrets** → RCA uses deterministic mode.
- Collector + analyzer run with `if: always()` and `continue-on-error`; the final step makes the job status equal the **test** outcome.
- **Sequential batches** (schedule, PR, manual run with no inputs): smoke + RCA unit tests → P0 → P1 → P2, one worker, with a pause between batches (`pause_seconds` input, default 120 s, 0–600). Smoke tests are excluded from later batches, so each test runs once. P0–P2 run only if smoke passed; a failing smoke gate usually means the site is unreachable or blocking, so no further requests are sent. The pause is in CI only (`tools/ci/pause.sh`); test code never uses fixed sleeps. Purpose: restrained traffic to a public site, not a way around its bot protection.
- Each batch writes a blob report; `playwright merge-reports --config playwright.merge.config.ts` combines them into the usual HTML/JSON/JUnit files, so RCA works unchanged.
- A `grep` or `fault_injection` input runs a single ordinary run instead of the batches.
- Artifacts: `playwright-report/`, `test-results/` (traces, screenshots, videos), `reports/` (JSON, JUnit, RCA), `blob-report/` (per-batch reports; RCA evidence paths point into `blob-report/resources/`).
- Setup: Settings → Secrets → Actions → `AI_API_KEY` (optional); Variables → `AI_PROVIDER`, `AI_MODEL`.

## Submission documents
| Document | Contents |
|---|---|
| [docs/test-strategy.md](docs/test-strategy.md) | Scope, priorities, tags, CI batching |
| [docs/traceability.csv](docs/traceability.csv) | Scenario → test → status (from run 51607053100) |
| [docs/architecture.md](docs/architecture.md) | Framework, RCA agent and CI run flow diagrams |
| [docs/assumptions-log.md](docs/assumptions-log.md) | Site behaviour assumed vs. observed |
| [docs/fault-injection.md](docs/fault-injection.md) | FI-01, FI-02 records with reviewer decisions |
| [docs/rca-evidence/](docs/rca-evidence/) | Original RCA bundles and reports from three CI runs |
| [docs/scorecard.md](docs/scorecard.md) | Quality metrics and mandatory gate checklist |
| [docs/ai-policy.md](docs/ai-policy.md) | Where AI is used, model choice, guardrails |
| [docs/security-controls.md](docs/security-controls.md) | Prompt-injection, redaction and schema controls with tests |
| [docs/prompt-log.md](docs/prompt-log.md) | AI-assisted changes and human decisions |

## Test data & isolation
Each test creates its own `@example.com` user via API 11 (or via UI when that is the scenario) and deletes it via API 12 in teardown, even on failure (`cleanup-log` attachment). Payment data is the dummy test card. No shared accounts.

## Limitations
- Third-party public site: data, markup and API wrappers may change — see `docs/assumptions-log.md`.
- Chromium only, to keep load low: 2 workers locally, 1 worker plus pauses between batches in CI.
- The site's bot check blocks automated browsers from some networks (local runs on 2026-12-15; some full CI runs). Batching lowers the chance of tripping it but cannot prevent it.
- Ad/analytics hosts are blocked to reduce noise.
- Invoice amount is asserted only when parseable.
- RCA rules are heuristics; every record is a hypothesis needing human review.
