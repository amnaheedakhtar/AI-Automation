# AI Level-3 QA: Playwright + Agentic RCA (Automation Exercise)

Production-style test automation for the public practice shop **https://automationexercise.com**, built with Playwright and TypeScript. It includes:

- **37 executable site tests** (25 UI/integration + 12 API) covering the 24 assignment scenarios `AE-01` to `AE-24`;
- **isolated test data**: every test creates its own throw-away account and deletes it afterwards;
- **GitHub Actions CI**: daily at 05:00 Pakistan time, on every pull request, and on demand;
- **an RCA (root-cause analysis) agent** that classifies every failure from evidence, with an optional AI second opinion and a human approval gate;
- **controlled fault-injection exercises** (FI-01, FI-02, and the stretch exercise FI-03) with human-reviewed decisions;
- **governance**: security controls, an AI usage policy, a prompt and decision log, and a quality scorecard.

Repository: https://github.com/amnaheedakhtar/AI-Automation · Reviewer: Naheed Akhtar

---

## Quick start: how to run this

You need **Node.js 22** (20+ works), **npm** and **Git**. Full details are in [Setup](#3-setup) and [Running the tests](#4-running-the-tests).

### A. On your computer

```bash
# 1. Get the code and install
git clone https://github.com/amnaheedakhtar/AI-Automation.git
cd AI-Automation
npm ci
npx playwright install --with-deps chromium

# 2. Check the setup (no network needed): type-check + lint, then 36 RCA/security unit tests
npm run check
npm run test:rca-unit

# 3. Run tests against the live site
npm run test:smoke                  # 7 quick smoke tests
npx playwright test --grep @AE-12   # one scenario
npm test                            # everything
npm run report                      # open the HTML report

# 4. After a failure: build the RCA report (no AI key needed)
npm run rca
cat reports/rca/rca-summary.md      # PowerShell: Get-Content reports/rca/rca-summary.md
```

If the UI tests time out and the screenshot shows *"Please wait while your request is being verified…"*, the site's bot check is blocking your network. Use option B; this project does not try to bypass the check.

### B. In GitHub Actions (recommended)

1. Open the repository → **Actions** → **Playwright QA + AI RCA** → **Run workflow**.
2. Pick the branch (normally `main`) and, optionally, fill in:
   - `grep`: a tag such as `@smoke`, `@P0` or `@AE-12` (leave empty for the full suite, about 8 minutes);
   - `fault_injection`: `FI-02` or `FI-03` to run a fault-injection exercise (**expected to fail**).
3. Click **Run workflow** and wait for it to finish.
4. Open the run: the **summary page** shows the RCA and quality summary. Under **Artifacts**, download `qa-report-<run id>-1`, unzip it, and open `playwright-report/index.html` or `reports/rca/rca-summary.md`.

The workflow also runs on every pull request and daily at 05:00 Pakistan time. The AI second opinion runs only if the `AI_API_KEY` repository secret is set, and never on pull requests; without it, RCA runs in deterministic mode.

---

## Contents
1. [Results at a glance](#1-results-at-a-glance)
2. [Prerequisites](#2-prerequisites)
3. [Setup](#3-setup)
4. [Running the tests](#4-running-the-tests)
5. [Test coverage](#5-test-coverage)
6. [Framework design](#6-framework-design)
7. [Test data, isolation and cleanup](#7-test-data-isolation-and-cleanup)
8. [Reports and evidence](#8-reports-and-evidence)
9. [CI/CD (GitHub Actions)](#9-cicd-github-actions)
10. [RCA agent](#10-rca-agent)
11. [Fault-injection exercises](#11-fault-injection-exercises)
12. [AI usage, security and governance](#12-ai-usage-security-and-governance)
13. [Repository layout](#13-repository-layout)
14. [Submission documents](#14-submission-documents)
15. [Limitations](#15-limitations)
16. [Troubleshooting](#16-troubleshooting)

---

## 1. Results at a glance

All numbers come from real CI runs. Details and links are in [docs/scorecard.md](docs/scorecard.md).

| Metric | Result |
|---|---|
| Full suite (run [51607053100](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100)) | 46 / 46 executed tests passed. 45 passed first time; 1 (AE-14) was flaky and passed on retry after an HTTP 503 from the site. 2 fault-injection tests skipped by design |
| UI / API | 25 UI + integration tests, 12 API tests (14 APIs, positive and negative) |
| Smoke stability | 4 runs on one commit: 3 passed; 1 was blocked by the site (HTTP 403), triaged and documented |
| RCA on known injected faults | 3 / 3 correct (FI-01 `TEST_SCRIPT_DEFECT`, FI-02 `ENVIRONMENT_OR_NETWORK`, FI-03 `TIMING_OR_FLAKINESS`) |
| AI second opinion | 6 / 6 agreed with the rules and the reviewer across FI-01, FI-02 and FI-03; median 5.7 s and about $0.012 per call |
| Time to triage | About 6 minutes from failure to recorded decision (FI-01 and FI-02) |
| Offline RCA, AI-merge, quality-report and security unit tests | 36 / 36 |
| Scheduled runs | 2 / 2 passed (26 Dec 2026). GitHub started them 4–5 hours after the scheduled time; see the scorecard |
| Mandatory gates | 6 / 6 ticked in the scorecard |

---

## 2. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20 or newer, **22 LTS recommended** (CI uses 22) | `package.json` requires `>=20` |
| npm | Comes with Node | |
| Git | Any recent version | |
| OS | Linux, macOS or Windows | Playwright installs its own Chromium |

If your system Node is older, install Node 22 with [nvm](https://github.com/nvm-sh/nvm):
```bash
nvm install 22
nvm use 22
node -v   # v22.x
```

---

## 3. Setup

```bash
# 1. Get the code
git clone https://github.com/amnaheedakhtar/AI-Automation.git
cd AI-Automation

# 2. Install exact dependency versions from package-lock.json
npm ci

# 3. Install the Chromium browser (and its OS libraries on Linux)
npx playwright install --with-deps chromium

# 4. Optional: local settings
cp .env.example .env      # PowerShell: Copy-Item .env.example .env

# 5. Check the setup (type-check + lint, no network)
npm run check

# 6. Check the RCA engine offline (36 tests, no browser, no network)
npm run test:rca-unit
```

### Environment variables (`.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `BASE_URL` | `https://automationexercise.com` | Site under test |
| `PW_WORKERS` | `2` locally, `1` in CI | Parallel workers. Kept low on purpose to limit load on a public site |
| `AI_PROVIDER` | `anthropic` | `anthropic` or `openai`, for the optional AI RCA step |
| `AI_MODEL` | `claude-sonnet-5-5` | Any model your provider or organisation approves |
| `AI_API_KEY` | empty | Optional. **Without it, RCA runs in deterministic mode** |
| `AI_DISABLED` | `false` | `true` forces model-free RCA even if a key is set |
| `FAULT_INJECTION` | empty | `FI-02` or `FI-03` turns on a fault-injection test |
| `RCA_BASE_REF` | `HEAD~1` | Git ref used by RCA to list "what changed" |

Never commit `.env` or real keys. In CI, the key comes only from the `AI_API_KEY` repository secret.

---

## 4. Running the tests

### Commands

| Command | What it does |
|---|---|
| `npm test` | All projects: `rca-unit`, `api`, `ui` (UI + integration). Fault-injection tests skip unless enabled |
| `npm run test:smoke` | Smoke subset `@smoke` (7 tests: AE-02, AE-06, AE-07, AE-11, AE-12, API-1, API-7) |
| `npm run test:p0` | All P0 (critical) scenarios |
| `npm run test:ui` / `npm run test:api` | One layer only |
| `npm run test:headed` | UI tests in a visible browser, 1 worker |
| `npm run test:rca-unit` | 36 offline tests: RCA rules, AI merge rules (simulated replies), AI call budget, quality summary, security controls |
| `npm run report:quality` | Quality summary of the last run → `reports/quality-summary.md` |
| `npm run smoke:x3` | Three smoke runs in a row → `reports/stability/summary.json` |
| `npm run fi:02` / `npm run fi:03` | Fault-injection tests (they are **expected to fail**) |
| `npm run rca` | Build the RCA report from the last run (`rca:collect` + `rca:analyze`) |
| `npm run report` | Open the HTML report of the last run |
| `npm run check` | `tsc --noEmit` + ESLint (also forbids fixed sleeps and force clicks) |

### Tags

Every test has tags, so you can pick any slice of the suite:

| Tag | Meaning |
|---|---|
| `@AE-01` … `@AE-24` | Scenario ID from the assignment catalogue |
| `@P0` / `@P1` / `@P2` | Risk priority (P0 = critical journey) |
| `@smoke` | Small fast subset used as the CI gate |
| `@negative` / `@edge` | Negative and boundary cases |
| `@api` | API-level test |
| `@flagship` | The end-to-end purchase journey (AE-15/16/17) |
| `@fault-injection` | FI-02 / FI-03 exercises |

Examples:
```bash
npx playwright test --grep @AE-12                 # one scenario
npx playwright test --grep "@P0.*@negative"       # critical negative cases
npx playwright test --grep @flagship --headed     # watch the purchase journey
npx playwright test --grep @P1 --grep-invert @api # P1 UI tests only
```

### Running AI-free RCA after a failure
```bash
npx playwright test --grep @AE-12
AI_DISABLED=true npm run rca     # PowerShell: $env:AI_DISABLED="true"; npm run rca
cat reports/rca/rca-summary.md
```

> **Note about local runs:** the site has a bot check. From some networks (including the one used to build this project), automated browsers are held on *"Please wait while your request is being verified…"*, and local UI tests time out. This is the site's protection, and this project does **not** try to bypass it (handout §4). `npm run check` and `npm run test:rca-unit` always work locally. The site tests are run in GitHub Actions. See [docs/assumptions-log.md](docs/assumptions-log.md), row 12.

---

## 5. Test coverage

The 24 scenarios, with priority, steps, data, oracle, layer, source mapping and current status, are in [docs/traceability.csv](docs/traceability.csv). The risk matrix is in [docs/test-strategy.md](docs/test-strategy.md).

### UI and integration tests (25)

| Area | Scenario | Test | File |
|---|---|---|---|
| Identity | AE-01 P0 | Register via UI, then delete via UI; API confirms the account is gone | `tests/ui/auth.spec.ts` |
| | AE-02 P0 `@smoke` | Valid login and logout | |
| | AE-03 P0 `@negative` | Wrong password; unknown email (2 tests) | |
| | AE-04 P1 `@negative` | Duplicate registration is rejected | |
| Catalogue | AE-06 P0 `@smoke` | Every product has a name and a positive price; detail page matches the card | `tests/ui/catalog.spec.ts` |
| | AE-07 P0 `@smoke` | Every "jeans" result is relevant, and the UI list equals API 5 | |
| | AE-08 P1 `@negative` | Zero-result search shows no products | |
| | AE-09 P1 | Category filter Women > Dress, then Men > Tshirts | |
| | AE-10 P1 | Brand page equals the API products of that brand | |
| Cart | AE-11 P0 `@smoke` | Two distinct items with correct prices | `tests/ui/cart.spec.ts` |
| | AE-12 P0 `@smoke` | Line total = unit price × quantity (4) | |
| | AE-12 P1 `@edge` | Large but site-accepted quantity (25) | |
| | AE-13 P0 `@edge` | Remove items until the cart is empty | |
| | AE-14 P0 | Guest cart is kept after login | |
| Checkout | AE-15/16/17 P0 `@flagship` | Search, quantity 4, second product, register at checkout, addresses equal the fixture, order with dummy card, invoice download, account deleted | `tests/ui/checkout.spec.ts` |
| | AE-15 P0 `@negative` | A guest cannot reach checkout without logging in | |
| | AE-17 P1 | Invoice download for a registered user | |
| Engagement | AE-18 P1 | Product review submission | `tests/ui/ancillary.spec.ts` |
| | AE-19 P1 | Contact form with file upload | |
| | AE-20 P2 | Subscription from the home and cart footers | |
| | AE-21 P2 | A recommended item can be added to the cart | |
| UI ↔ API | AE-16 P0 | Checkout address equals the fixture **and** the API 14 user record | `tests/integration/consistency.spec.ts` |
| | AE-24 P1 | UI product list equals API 1; UI brand sidebar equals API 3 (2 tests) | |

### API tests (12, `tests/api/`)

| Test | Scenario | Checks |
|---|---|---|
| API-1 `@smoke` | AE-06, AE-24 | `GET productsList`: HTTP 200, list matches the schema |
| API-2 | AE-23 | `POST productsList` → `responseCode` 405 |
| API-3 | AE-10 | `GET brandsList` contains the brands used by UI tests |
| API-4 | AE-23 | `PUT brandsList` → 405 |
| API-5 | AE-07 | `searchProduct` "jeans": every result relevant |
| API-5 negative | AE-08 | Unknown term → 200 with an empty list |
| API-6 | AE-08 | `searchProduct` without the parameter → 400 |
| API-7 `@smoke` | AE-05 | `verifyLogin` valid → 200 "User exists!" |
| API-8 | AE-05 | `verifyLogin` without email → 400 |
| API-9 | AE-23 | `DELETE verifyLogin` → 405 |
| API-10 | AE-03, AE-05 | `verifyLogin` invalid → 404 "User not found!" |
| API-11..14 | AE-22 | Create → read → update → read → delete → confirm deleted, plus duplicate create |

**Oracles go beyond "the page is visible":** they compare against the fixture, check arithmetic on parsed prices, check that UI and API sets are equal, and check the server state after an action (API 14). Every assertion message carries its scenario ID and priority, for example `AE-12 [P0] total = unit price x quantity`.

---

## 6. Framework design

Architecture diagrams (framework, RCA agent, CI run flow) are in [docs/architecture.md](docs/architecture.md).

| Layer | Where | What it does |
|---|---|---|
| Page objects | `src/pages/` | One class per page (`AuthPage`, `ProductsPage`, `ProductDetailPage`, `CartPage`, `CheckoutPage`, `ContactPage`). Tests describe *what*; page objects know *how* |
| API client | `src/api/AutomationExerciseApi.ts` | Typed methods for all 14 APIs. Responses are validated with **zod** schemas (`src/api/schemas.ts`). The site sends JSON with a `text/html` content type, so the body is parsed as text |
| Fixtures | `src/fixtures/test.ts` | Unique users, API setup and teardown, cleanup log, ad-noise blocking, consent-banner handler, and failure evidence capture (console errors, failed requests, HTTP errors, block-page marker) |
| Test data | `src/data/` | Typed builders. Unique e-mails on `@example.com`, dummy payment card only |
| Utilities | `src/utils/` | Price parsing (`money.ts`), redaction and sanitising (`sanitize.ts`), logging, assertion helpers |
| Config | `config/env.ts`, `playwright.config.ts` | Non-secret settings, projects, reporters, trace/screenshot/video on failure |

**Locator policy** ([skills/playwright.md](skills/playwright.md)):
1. Role, label or text locators first.
2. The site's dedicated `data-qa` test attributes next (`getByTestId`, with `testIdAttribute: 'data-qa'`), because the site's forms have no labels.
3. CSS only where nothing better exists, and explained.

**No fixed sleeps and no force clicks:** ESLint enforces this (`npm run check`). Waiting is done with web-first assertions (`expect(...).toBeVisible()`, `toHaveURL`, and so on).

**Playwright projects:** `rca-unit` (offline), `api`, `ui` (UI + integration, Desktop Chrome 1366×900) and `fault-injection` (0 retries). Timeouts: 90 s per test, 10 s per assertion, 15 s per action, 45 s per navigation. Retries: 1 in CI, 0 locally.

---

## 7. Test data, isolation and cleanup

- **No shared accounts.** Each test that needs a user creates its own unique account through API 11 (or through the UI, when registration is the scenario itself).
- **Cleanup always runs.** Fixture teardown deletes the account through API 12, **even when the test fails**. The result is attached to the report as `cleanup-log`. The test e-mail is redacted in it.
- **Safe parallelism.** Unique IDs and per-test fixtures mean tests never depend on each other or on run order.
- **Dummy data only.** Invented names and addresses on `@example.com`, and the site's dummy test card. No personal or payment data in code, prompts, traces or reports.
- **Prices are read at run time**, not hard-coded, so catalogue changes on the site do not break the arithmetic checks.

---

## 8. Reports and evidence

After any run:

| Output | Path | Use |
|---|---|---|
| HTML report | `playwright-report/` | `npm run report` |
| JSON results | `reports/playwright-results.json` | Input to RCA and the scorecard |
| JUnit XML | `reports/junit.xml` | CI tools |
| Trace, screenshot, video | `test-results/` | Kept on failure. Open a trace with `npx playwright show-trace <trace.zip>` |
| RCA bundle | `reports/rca/bundle.json` | Deterministic evidence per failure |
| RCA report | `reports/rca/rca-report.json`, `rca-summary.md` | Classification, hypotheses, confidence, recommended action |
| Quality summary | `reports/quality-summary.md`, `.json` | Pass and flaky rate, duration, RCA results, AI agreement, latency and cost, release hint (also in the job summary) |
| RCA audit log | `reports/rca/audit.jsonl` | Every RCA step and any model call (provider, model, prompt hash, latency, outcome) |

`reports/`, `playwright-report/` and `test-results/` are git-ignored. Saved examples from real CI runs are in [docs/rca-evidence/](docs/rca-evidence/).

---

## 9. CI/CD (GitHub Actions)

Workflow: [.github/workflows/playwright.yml](.github/workflows/playwright.yml)

### Triggers
| Trigger | When |
|---|---|
| `schedule: '0 0 * * *'` | Daily at 00:00 UTC = **05:00 Asia/Karachi** (Pakistan has no daylight saving). Runs only from the default branch (`main`) |
| `pull_request` | Every PR. **No secrets** are given to PR runs, so their RCA is always deterministic |
| `workflow_dispatch` | Manual run from the Actions tab, with optional inputs (below) |

### What a normal run does
1. `npm ci`, `npm run check`, install Chromium.
2. **Batch 1: smoke gate + RCA unit tests.** If smoke fails, P0–P2 are skipped. A failing smoke run usually means the site is blocking the runner, so the workflow stops sending it requests.
3. **Pause** (default 120 s) → **Batch 2: P0** → pause → **Batch 3: P1** → pause → **Batch 4: P2**. Each batch uses `--grep-invert @smoke`, so every test runs exactly once.
4. **Merge reports:** each batch writes a blob report, and `playwright merge-reports --config playwright.merge.config.ts` combines them into one HTML/JSON/JUnit set.
5. **RCA** (`rca:collect`, then `rca:analyze`) runs with `if: always()`, so failed runs still get an RCA.
6. **Quality summary** (`if: always()`, `npm run report:quality`): pass and flaky rate, duration, RCA and AI results, and a release hint, in the job summary. It only reports; a human decides go/no-go.
7. **Upload artifacts** (`if: always()`): `playwright-report/`, `test-results/`, `reports/`, `blob-report/`.
8. **Propagate test outcome:** the job status is the **test** result only. A failure in the RCA or AI step can never hide a test failure or fail a green run.

All batches use **1 worker**. This is restrained traffic to a public site (handout §4), not a way around its bot protection. The pause exists only in CI (`tools/ci/pause.sh`); test code never sleeps. A full run takes about 8 minutes, mostly pauses.

### Running it manually
GitHub → **Actions** → **Playwright QA + AI RCA** → **Run workflow**:

| Input | Example | Effect |
|---|---|---|
| `grep` | `@smoke`, `@P0`, `@AE-12` | Single run of just that tag (no batches) |
| `fault_injection` | `FI-02` or `FI-03` | Single run of that fault-injection test (expected to fail) |
| `pause_seconds` | `120` | Pause between batches, 0–600 |
| `repeat_each` | `3` | Fault-injection runs only: run the test N times (1–5) to show the failure is reproducible |
| `fi03_delay_ms` | `3000` | FI-03 only: delay added to the add-to-cart response (0–20000 ms). The default 12000 fails, 3000 passes |

### Secrets and variables (optional)
Settings → Secrets and variables → Actions:
- Secret `AI_API_KEY`: turns on the AI second opinion (not used on PR runs).
- Variables `AI_PROVIDER`, `AI_MODEL`: override the defaults (`anthropic`, `claude-sonnet-5-5`).

### Downloading results
Open the run → **Artifacts** → `qa-report-<run id>-<attempt>` → unzip → open `playwright-report/index.html` or `reports/rca/rca-summary.md`. The RCA summary is also shown on the run's summary page.

---

## 10. RCA agent

Code: `tools/rca/` · Policy: [skills/rca.md](skills/rca.md) · Orchestration: [agents/orchestrator.md](agents/orchestrator.md)

```
Playwright JSON ─► collect.ts ─► bundle.json ─► classify.ts (deterministic rules) ─┐
                  (error, step, stack, retries,                                     ├─► analyze.ts ─► rca-report.json
                   console, network, HTTP errors,  ai.ts (optional, sanitised, ─────┘                 rca-summary.md
                   block-page marker, git diff)    schema-checked second opinion)                     audit.jsonl
                                                                                                      ↓
                                                                                       human reviewer approves / rejects
```

**Stages** (handout §10): *Detect* (test ID, error, stack, retries, run URL, commit SHA) → *Collect* (trace, screenshot, console errors, sanitised request failures, changed files) → *Correlate* (first failure vs downstream symptoms) → *Hypothesize* (ranked causes with evidence for and against) → *Recommend* (category, confidence, severity, reproduction, fix, owner, next action) → *Publish* (Markdown + JSON, UNKNOWN cases included).

**Categories:** `PRODUCT_DEFECT`, `TEST_SCRIPT_DEFECT`, `LOCATOR_OR_UI_CHANGE`, `TEST_DATA_OR_STATE`, `ENVIRONMENT_OR_NETWORK`, `TIMING_OR_FLAKINESS`, `THIRD_PARTY_DEPENDENCY`, `UNKNOWN`.

**Confidence rules (summary):**
- ≥ 0.80 when two independent signals agree; < 0.50 is reported as `UNKNOWN`.
- −0.15 if the trace is missing.
- −0.10 and the flag `CLOSE_COMPETING_HYPOTHESIS` when the runner-up is within 0.15.
- `PRODUCT_DEFECT` is capped at 0.45 automatically: a product claim always needs human validation.
- Site blocks (HTTP 403/429/503 on a page or API, the verification page, or "queue full") score `ENVIRONMENT_OR_NETWORK` 0.9 and rule out locator or product causes.
- Failed images, fonts and stylesheets are ignored as noise.
- Every record has `requires_human_approval: true`.

**Output** follows the JSON schema [tools/rca/rca-record.schema.json](tools/rca/rca-record.schema.json).

**AI is optional.** With no `AI_API_KEY` (or `AI_DISABLED=true`), RCA is fully deterministic and still writes the same JSON and Markdown. When a key is present (never on PR runs), the model sees only a small, sanitised, clipped evidence summary, and its answer must match a schema. The AI **cannot** upgrade an injected fault to `PRODUCT_DEFECT`. If it disagrees with the rules, confidence goes down and the record is flagged for review. The first AI-assisted run (FI-03 × 3, run 52469643330) gave 3 / 3 valid opinions that agreed with the rules, at a median 5.9 s and about $0.012 per call; see [docs/ai-policy.md](docs/ai-policy.md) and [docs/rca-evidence/fi-03-ai-run/](docs/rca-evidence/fi-03-ai-run/).

---

## 11. Fault-injection exercises

Full records, with before/after runs, commit IDs, the RCA verdict, the rebuttal and the human decision, are in [docs/fault-injection.md](docs/fault-injection.md). The original RCA files are in [docs/rca-evidence/](docs/rca-evidence/).

| Exercise | How it is injected | RCA result | Human decision |
|---|---|---|---|
| **FI-01 script fault** | On branch `fault/fi-01-wrong-cart-total`, the expected cart total in AE-12 is changed (`bash tools/fault-injection/fi-01-create-branch.sh`) | `TEST_SCRIPT_DEFECT` 0.75, pointing at the changed spec file | Accepted; minimal fix `b0c4675`; the after-run passed (PR #1) |
| **FI-02 network fault** | Inside the test only, `page.route` aborts the add-to-cart request (`npm run fi:02` or CI input `FI-02`) | `ENVIRONMENT_OR_NETWORK` 0.8, test-controlled, `PRODUCT_DEFECT` ruled out | Accepted; the control run without the fault passed |
| FI-03 timing fault (stretch) | Delayed add-to-cart response inside the test, no sleeps (`npm run fi:03` or CI input `FI-03`) | `TIMING_OR_FLAKINESS` 0.8 on 3 / 3 repeats; runner-up `LOCATOR_OR_UI_CHANGE` 0.6 | Accepted; isolation run with a 3 s delay passed 3 / 3 |

Injected faults affect only this test context; nothing is sent to or changed on the real site. No product defect is claimed from injected behaviour.

---

## 12. AI usage, security and governance

- **AI-assisted development:** code and docs were drafted with Claude Code (Claude Opus 5.5). Every change went through human review, type checks, lint and executed tests, via branch → pull request → CI → human merge. There is no autonomous merge. Key prompts, the AI's output, the problems found and the human decisions are logged in [docs/prompt-log.md](docs/prompt-log.md).
- **Untrusted input:** site content, logs and tool responses are treated as data. Evidence is wrapped and passed through an instruction filter. The system prompt forbids following embedded instructions.
- **Data minimisation:** only clipped error text, step names and URLs without query strings go to a model. E-mails, card-like numbers and secrets are redacted.
- **Proven by tests:** `tools/rca/security.spec.ts` (SEC-1 to SEC-6) covers prompt injection, redaction, URL sanitising, clipping, schema rejection and the no-key fallback. It runs offline with `npm run test:rca-unit`. Details, and known gaps of the filter, are in [docs/security-controls.md](docs/security-controls.md).
- **Credentials:** the key is used only through CI secrets, never on PR runs, and never written to reports.
- **Site etiquette:** low worker count, restrained retries, spaced batches, ad hosts blocked as noise, and no attempt to bypass the site's anti-bot controls.

---

## 13. Repository layout

```
.github/workflows/playwright.yml   CI: schedule 05:00 PKT, PR, manual; batches; RCA always runs
config/env.ts                      non-secret settings (base URL, workers, blocked ad hosts)
playwright.config.ts               projects, reporters, timeouts, evidence on failure
playwright.merge.config.ts         merges per-batch blob reports in CI
src/api/                           typed API client + zod schemas
src/pages/                         page objects
src/fixtures/test.ts               unique users, setup/cleanup, evidence capture
src/data/                          typed dummy test data
src/utils/                         money parsing, sanitising, logging, assertions
tests/ui/                          auth, catalog, cart, checkout, ancillary
tests/api/                         products, brands, users (positive + negative)
tests/integration/                 UI ↔ API consistency
tests/fault-injection/             FI-02, FI-03
tools/rca/                         collect, classify, ai, analyze, schema, unit + security tests
tools/ci/pause.sh                  pause between CI batches
tools/fault-injection/             FI-01 branch script
tools/stability/                   3× smoke runner
skills/                            test-design, playwright, rca, review skill contracts
agents/orchestrator.md             when each skill runs, tools, budgets, exit conditions
docs/                              submission documents (below)
```

---

## 14. Submission documents

| Document | Contents |
|---|---|
| [docs/test-strategy.md](docs/test-strategy.md) | Objective, scope, risk matrix, approach, entry/exit criteria, coverage gaps |
| [docs/traceability.csv](docs/traceability.csv) | 24 scenarios → tests, oracles, evidence and status |
| [docs/architecture.md](docs/architecture.md) | Framework, RCA agent and CI run-flow diagrams; design decisions |
| [docs/assumptions-log.md](docs/assumptions-log.md) | Site behaviour assumed vs. observed |
| [docs/fault-injection.md](docs/fault-injection.md) | FI-01, FI-02, FI-03 records with reviewer decisions |
| [docs/rca-evidence/](docs/rca-evidence/) | Original RCA bundles and reports: 3 injected failures + 1 normal run |
| [docs/scorecard.md](docs/scorecard.md) | Pass rate, flaky rate, duration, RCA accuracy, time to triage, gates |
| [docs/ai-policy.md](docs/ai-policy.md) | Where AI is used, model/provider choice, guardrails, cost |
| [docs/security-controls.md](docs/security-controls.md) | Prompt-injection, redaction and schema controls, with tests |
| [docs/prompt-log.md](docs/prompt-log.md) | AI prompts and outputs, challenges, human decisions |
| [skills/](skills/), [agents/](agents/) | Skill contracts and the orchestrator |

---

## 15. Limitations

- **Third-party public site:** data, markup and API responses can change without notice. Observed behaviour is recorded in [docs/assumptions-log.md](docs/assumptions-log.md).
- **The site's bot protection** blocks automated browsers from some networks (local runs here), and sometimes blocks CI runners (verification page, HTTP 503 "queue full", HTTP 403). Batching lowers the chance but cannot prevent it. Blocked runs are triaged, not hidden.
- **Chromium only**, to keep load low. No cross-browser, mobile, visual or accessibility checks.
- **Invoice format is undocumented:** the amount is checked only when it can be parsed.
- **Search relevance oracle** is "the name contains the term".
- **RCA rules are heuristics.** Every record is a hypothesis that needs human review. The AI second opinion agreed with the rules and the reviewer in 6 / 6 calls across all three injected faults (FI-01, FI-02, FI-03), but it has not yet been measured on real, unlabelled failures, so that rate is not yet representative.
- **Timing RCA and the fault label:** FI-03 was first classified correctly only because the test is labelled FI-03. Since 2026-12-29 the fixture records requests still waiting for a response when a test fails, and a first-party request pending for 5 s or more counts as timing evidence, so an unlabelled slowdown is no longer read as a locator problem (confirmed in CI run 52502804586: the add-to-cart request was still waiting after 10.1 s; without the label the verdict is still `TIMING_OR_FLAKINESS` 0.75). Remaining limit: a slow request that finishes just before the timeout is not recorded as pending.

---

## 16. Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| UI tests time out locally; the screenshot shows "Please wait while your request is being verified…" | The site's bot check is blocking your network | Run in GitHub Actions. Do not try to bypass it |
| API test fails with `returned non-JSON body (HTTP 403)` or `(HTTP 503)` | The site refused or was overloaded | Re-run later. RCA classifies it as `ENVIRONMENT_OR_NETWORK` |
| `SyntaxError` or unsupported-engine errors on install | Node too old | `nvm install 22 && nvm use 22`, then `npm ci` again |
| `browserType.launch: Executable doesn't exist` | Browser not installed | `npx playwright install --with-deps chromium` |
| Fault-injection test fails | That is expected | It is designed to fail; check the RCA output instead |
| RCA says "no AI_API_KEY (model-free fallback)" | No key set | That is normal; deterministic RCA is complete on its own |
| The scheduled run did not fire, or started hours late | Schedules run only from `main`. GitHub queues scheduled runs and starts them when it has capacity: here they started 4–5 hours late, and one slot was skipped | Check later with Actions → Event → `schedule`, or start a manual run |
