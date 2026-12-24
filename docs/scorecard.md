# Quality scorecard

Fill from real runs only (`reports/`, CI artifacts, `reports/stability/summary.json`). Leave blank rather than estimate.

| Metric | Source | Value |
|---|---|---|
| Execution pass rate (full suite) | `playwright-results.json` stats | 46 / 46 executed tests passed (100%), 2 skipped by design (fault-injection, run only on demand). 45 on the first attempt, 1 after a retry. Run [51607053100](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100), commit `b0c4675`, 2026-12-24 |
| Flaky / retry rate | stats.flaky ÷ total | 1 / 46 executed (2.2%) in run [51607053100](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100): AE-14, first attempt hit HTTP 503 on `/view_cart`, passed on retry. RCA `ENVIRONMENT_OR_NETWORK` 0.7 |
| Suite duration (CI) | stats.duration | Full suite in sequential batches (1 worker), run 51607053100: 463 s from first to last test, which includes the 3 × 120 s pauses between batches; the 49 test attempts themselves took 92 s in total. Smoke subset: 9–22 s |
| Smoke stability (3 consecutive runs) | CI artifacts (`reports/playwright-results.json`) | 4 runs on commit `eb8a23f`, 2026-12-24: [51615336658](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51615336658) 7/7 (18 s); [51615726528](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51615726528) 0/7, triaged below; [51616354838](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51616354838) 7/7 (22 s); [51616909962](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51616909962) 7/7 (9 s). Runs 3–4 are consecutive passes; run 2 is a documented, triaged site block (not a test failure) |
| RCA classification accuracy on known injections | FI-01, FI-02 records | 2 / 2: FI-01 `TEST_SCRIPT_DEFECT` 0.75, FI-02 `ENVIRONMENT_OR_NETWORK` 0.8 (`docs/fault-injection.md`) |
| RCA unit tests | `npm run test:rca-unit` | 9 / 9 RCA rule tests in every CI run listed above. Since then, 6 security tests (SEC-1..6) and 7 site-block / static-noise rule tests (`6fbb76d`) were added: 22 / 22 locally on 2026-12-24 |
| Time to triage (failure → reviewed RCA) | CI report end time vs. commit that records the reviewer decision | FI-01: about 6 min. AE-12 failed at 19:35:58 PKT (run 51605880321); the reviewer accepted `TEST_SCRIPT_DEFECT` and the fix commit `b0c4675` is 19:41:56; the verifying run finished 19:50:24 (about 14 min from failure to verified fix). FI-02: about 6 min. AE-11 failed at 20:10:59 PKT (run 51611749555); decision recorded in `89d5398` at 20:17:23. 2026-12-24. The time the RCA report was read was not logged separately, so these include reading the report and making the change |
| AI agreement rate with deterministic rules | `rca-report.json` ai.agreement | Not measured: all runs so far in deterministic mode (no `AI_API_KEY`) |
| Model latency (median) | `audit.jsonl` latencyMs | Not measured: no model calls yet |
| Maintenance effort (locator/script fixes this cycle) | commits | 1 genuine script fix: `282dc55` (price parser read `Rs.` dot as a decimal; fixed 4 failing tests). 0 locator fixes. FI-01 fix `b0c4675` is an injected-fault revert, not maintenance |

## Smoke run 2 triage (51615726528)
- **Symptom:** all 7 smoke tests failed on both attempts. API calls: `returned non-JSON body (HTTP 403)` with an empty body; UI: `GET /products -> 403`, screenshots are blank white pages.
- **Cause:** the public site refused requests from that CI runner (HTTP 403). Same commit `eb8a23f` passed 4 minutes before (run 1) and 2 minutes after (run 3). Classification: `ENVIRONMENT_OR_NETWORK`. Not a test or product defect.
- **RCA accuracy on this run:** 3 / 7 correct. API-1, API-7, AE-02 -> `ENVIRONMENT_OR_NETWORK` 0.55 (correct). AE-06, AE-07, AE-11, AE-12 -> `LOCATOR_OR_UI_CHANGE` 0.6 (wrong: the page never loaded). The rules score 5xx responses and failed requests but not a 403 on the main document. Fixed in `6fbb76d`: replaying this run's bundle now gives 7 / 7 `ENVIRONMENT_OR_NETWORK` 0.9.

## Mandatory gate checklist
- [x] Reproducible repo (`npm ci && npm test` works from README): reproduced in CI from a clean checkout on every run (`npm ci`, `npm run check`, Playwright install, tests). Local runs complete `npm ci`, `npm run check` and the 22 offline RCA/security tests; local site tests are blocked by the site's bot check from this network (site-related blocker, evidenced in `docs/assumptions-log.md` row 12)
- [x] ≥ 18 passing UI cases and ≥ 8 API assertions (site blockers evidenced): 25 UI/integration + 12 API passing in run [51607053100](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100)
- [x] CI artifact capture (PR run + scheduled/manual run): PR runs [51605880321](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51605880321) / [51607053100](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100); manual runs [51611749555](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51611749555), smoke runs above
- [x] Two labelled fault-injection RCAs: FI-01, FI-02 in `docs/fault-injection.md`
- [x] One human-reviewed patch validation (FI-01 fix PR): PR #1, fix `b0c4675`, reviewer Naheed Akhtar
- [x] Prompt/skill and security controls demonstrated: `docs/security-controls.md`, offline tests SEC-1..6 in `tools/rca/security.spec.ts`, skill files in `skills/`
