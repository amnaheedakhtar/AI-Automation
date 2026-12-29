# Architecture

```mermaid
flowchart LR
  subgraph Triggers
    S[Schedule 00:00 UTC = 05:00 PKT]
    PR[Pull request]
    M[workflow_dispatch]
  end

  subgraph Framework["Playwright framework (TypeScript)"]
    F[Fixtures<br/>unique users, API setup,<br/>cleanup, evidence capture]
    PO[Page objects<br/>src/pages]
    API[Typed API client<br/>src/api + zod]
    T[Tests<br/>ui / api / integration / fault-injection]
  end

  subgraph Evidence
    R[JSON + JUnit + HTML reports]
    TR[Trace / screenshot / video]
    EV[rca-evidence + cleanup-log attachments]
  end

  subgraph RCA["RCA agent (tools/rca)"]
    C[collect.ts<br/>deterministic bundle]
    CL[classify.ts<br/>rules + hypotheses]
    AI[ai.ts<br/>optional model,<br/>sanitised, schema-checked]
    A[analyze.ts<br/>merge + publish]
  end

  subgraph Human["Human approval gate"]
    REV[Reviewer verifies<br/>evidence + class]
    FIX[Repair branch / PR]
    REL[Release go/no-go]
  end

  S & PR & M --> T
  F --> T
  PO --> T
  API --> T
  T --> R & TR & EV
  R & EV --> C --> CL --> A
  CL --> AI --> A
  A -->|rca-report.json, rca-summary.md, audit.jsonl| REV
  REV --> FIX -->|CI gate| T
  REV --> REL
```

## CI run flow (`.github/workflows/playwright.yml`)

The public site limits automated traffic (bot check, HTTP 503 "queue full", HTTP 403), so a default run sends its requests in small, spaced batches with one worker instead of all at once. This spaces out the load on the site; it does not bypass or disguise anything (see `assumptions-log.md` row 12).

```mermaid
flowchart TD
  START[Trigger: schedule / PR / manual] --> SETUP[npm ci, npm run check,<br/>install Chromium]
  SETUP --> Q{grep tag or<br/>fault_injection input?}
  Q -->|yes| SINGLE[Single run<br/>with the filter / FI spec]
  Q -->|no| B1[Batch 1: smoke gate<br/>+ rca-unit tests]
  B1 -->|smoke failed| MERGE
  B1 -->|smoke passed| P1[pause 120 s] --> B2[Batch 2: P0 minus smoke]
  B2 --> P2[pause] --> B3[Batch 3: P1 minus smoke]
  B3 --> P3[pause] --> B4[Batch 4: P2 minus smoke]
  B4 --> MERGE[merge-reports<br/>blob reports into one HTML/JSON/JUnit]
  SINGLE --> COLLECT
  MERGE --> COLLECT[rca:collect<br/>deterministic bundle]
  COLLECT --> ANALYZE[rca:analyze<br/>rules + optional AI<br/>no secrets on PR runs]
  ANALYZE --> QS[report:quality<br/>pass/flaky rate, RCA, AI cost<br/>release hint for a human]
  QS --> UP[Upload reports + RCA artifacts]
  UP --> STATUS[Job status = test batches only]
```

- Every batch uses `PW_WORKERS=1`. The pause length is `PAUSE_SECONDS` (0–600, default 120, in `tools/ci/pause.sh`).
- If the smoke gate fails, the later batches are skipped. The run fails fast instead of sending the remaining tests to a site that is already refusing this runner.
- `playwright.merge.config.ts` uses `testDir: './tests'`, so the merged report shows the same file paths as a single run.
- The RCA and upload steps run with `always()`, so a failed run still produces its evidence. The last step sets the job status from the test batches only, so a failing RCA step cannot hide a test failure or fail a green run.

## Data flow
1. CI (or local) runs Playwright → `reports/playwright-results.json`, JUnit, HTML, traces. In CI's batched mode these come from `merge-reports`.
2. `rca:collect` builds `reports/rca/bundle.json` (works with no report).
3. `rca:analyze` classifies each failure deterministically; if a key is configured and the event is not a PR, it asks the model for a second opinion with sanitised evidence and merges under strict rules.
4. Artifacts are uploaded; the job status mirrors the **test** step.
5. A human reviews the RCA, approves or rejects, and any repair goes through a branch + PR + CI.

## Key design decisions
| Decision | Reason |
|---|---|
| Accounts created via API, UI only where the scenario is about the UI | Faster, less site traffic, reliable cleanup |
| `data-qa` via `getByTestId` | The site's forms have no labels; these are dedicated test attributes |
| Ad/analytics hosts blocked | Removes non-product noise (vignettes, slow ads); documented, not an anti-bot bypass |
| Sequential batches, 1 worker, smoke gate first | The site throttles or blocks bursts of automated traffic. A failing smoke run stops early |
| Deterministic rules first, AI second | RCA still works with AI disabled; AI can't override evidence |
| PRODUCT_DEFECT capped at 0.45 automatically | A product claim needs human validation |
