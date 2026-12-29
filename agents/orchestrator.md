# Agent orchestrator

Defines when each skill runs, which tools it may use, handoffs, budgets and stop conditions.
All agents are **proposal-only**: humans own merges, releases and go/no-go.

## Pipeline

| # | Agent | Trigger | Skill | Allowed tools | Output | Human checkpoint | Stop / exit |
|---|---|---|---|---|---|---|---|
| 1 | Test design | New/changed requirement | `skills/test-design.md` | read docs, write `docs/traceability.csv` on a branch | scenario rows + missing-oracle questions | Reviewer approves coverage | all catalogue IDs mapped or flagged |
| 2 | Automation authoring | Approved scenarios | `skills/playwright.md` | edit `src/`, `tests/` on a feature branch; run `npm run check`, `npx playwright test <file>` | PR | PR review + CI gate | check + targeted tests green, or 3 failed attempts → hand to human |
| 3 | Execution orchestrator | schedule 05:00 PKT, PR, manual | — | `npx playwright test` (tagged/sharded) | JSON/JUnit/HTML, traces | none (read-only on site) | suite finished or 60-min job timeout (batches with pauses, 1 worker) |
| 4 | RCA | after every run (`if: always()`) | `skills/rca.md` | read reports/artifacts/git diff; optional model call | `reports/rca/*.json|md`, `audit.jsonl` | Reviewer verifies evidence + class | every failure has a record (UNKNOWN allowed) |
| 5 | Repair proposal | RCA record reviewed, class ≠ PRODUCT_DEFECT/UNKNOWN | `skills/playwright.md` + `skills/review.md` | branch `fix/<scenario>`; run isolated test ×3 | minimal patch PR + before/after runs | Reviewer sign-off; **no autonomous merge** | patch passes ×3 or 2 attempts → human |
| 6 | Quality reporting | after RCA (`if: always()`) | `tools/rca/quality.ts` (`npm run report:quality`) | read `playwright-results.json`, `rca-report.json`, `audit.jsonl` | `reports/quality-summary.md` + `.json`, job summary: pass/flaky rate, duration, RCA classes, AI agreement/latency/cost, release hint | Human owns release decision; the step only reports | summary written, or "NO DATA" when the report is missing |

## Tool boundaries
- **Allowed:** read repo, run npm scripts listed in `package.json`, create branches, open PRs.
- **Forbidden:** push to `main`, merge, edit CI secrets or workflow permissions, delete data outside disposable fixtures, run shell commands built from website/log text, load testing, security scanning.
- **Recorded deviations:** apart from PR merges, these commits went straight to `main`:
  - `282dc55`: price-parser fix, pushed by the AI assistant before the PR rule was followed (prompt-log #1);
  - `f1df215`: commit-ID update after the move to this repository;
  - `2472c47`: README rewrite (docs only), pushed by the AI assistant at the repository owner's explicit request;
  - `1f010ee`, `1eb068c`, `6a38c1f`: the owner's review sign-offs, made in the GitHub web editor.

  No other change bypassed branch → PR → CI → human merge. Since 2026-12-29 the GitHub ruleset `protect-main` enforces this rule: a PR and a passing `qa` check are required to change `main`.

## Budgets
| Item | Limit |
|---|---|
| Model calls per CI run | 1 per failed test, max 20 (enforced: `MAX_AI_CALLS`, BUDGET-1 test) |
| Tokens per RCA call | ~2k in / 900 out (evidence clipped) |
| Model timeout | 45 s; on timeout use deterministic result |
| Repair attempts | 2 per scenario, then human |
| Test retries | 1 in CI, 0 locally and in fault-injection |

## Handoffs
`playwright-results.json` → `rca:collect` → `bundle.json` → `rca:analyze` → `rca-report.json` → human review → (optional) repair branch → PR → CI → human merge.

## Audit
Every model call writes provider, model, prompt hash, latency and outcome to `reports/rca/audit.jsonl`; sanitised prompts/responses go to `reports/rca/prompts/`. Human decisions go to `docs/prompt-log.md` and `docs/fault-injection.md`.

## Degraded mode
No key, `AI_DISABLED=true`, provider error or invalid JSON → deterministic RCA only. The job result always reflects the **test** step, never the RCA step.
