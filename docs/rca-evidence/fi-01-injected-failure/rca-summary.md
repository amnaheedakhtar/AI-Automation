# RCA summary

- Commit: `9fbe559dac43` on `fault/fi-01-wrong-cart-total` (pull_request)
- Run: https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51605880321
- Report found: yes
- Results: 15 passed, 1 failed, 0 flaky, 0 skipped in 22s
- RCA mode: deterministic only — no AI_API_KEY (model-free fallback)

| Scenario | Test | Classification | Confidence | Severity | Flags |
|---|---|---|---|---|---|
| AE-12 | ui/cart.spec.ts > Cart > AE-12 quantity calculation from product detail | **TEST_SCRIPT_DEFECT** | 0.75 | high | CLOSE_COMPETING_HYPOTHESIS |

## AE-12 — TEST_SCRIPT_DEFECT (0.75)

**Symptom:** Error: AE-12 [P0] total = unit price x quantity | Expected: 2500 | Received: 2000

**First failure:** tests/ui/cart.spec.ts:35

**Hypotheses (ranked):**
- TEST_SCRIPT_DEFECT — 0.85
  - for: value assertion failed and failing spec tests/ui/cart.spec.ts changed since HEAD~1
- ENVIRONMENT_OR_NETWORK — 0.8
  - for: 1 first-party request failure(s) in rca-evidence
- PRODUCT_DEFECT — 0
  - against: network failures present: symptom may be downstream of transport failure
  - against: test code changed in this diff; script change is the simpler explanation
- LOCATOR_OR_UI_CHANGE — 0
  - against: element missing is explained by failed request
- TIMING_OR_FLAKINESS — 0
  - against: failed consistently across 2 attempts

**Evidence:**
- trace: blob-report/resources/96422f6891b3a1a5d549f74371e93f3bcd39aa42.zip
- screenshot: blob-report/resources/6968d1f1c83c67f848dfda31621e9e0320e0ccaf.png
- video: blob-report/resources/af2af8b23ee7fbe7f01f64cf2524852610465d88.webm
- failing-assertion: tests/ui/cart.spec.ts:35
- request-failure(third-party): GET http://fonts.googleapis.com/css -> mixed-content
- request-failure(third-party): GET http://fonts.googleapis.com/css -> mixed-content
- request-failure(third-party): GET http://fonts.googleapis.com/css -> mixed-content
- request-failure(third-party): GET http://fonts.googleapis.com/css -> mixed-content
- request-failure(third-party): GET http://fonts.googleapis.com/css -> mixed-content
- code-diff: test/src files changed since base ref (see run.changedFiles)

**Validate:** Re-run isolated (npx playwright test tests/ui/cart.spec.ts:24 --project=ui --repeat-each=3 --retries=0); open trace (npx playwright show-trace blob-report/resources/96422f6891b3a1a5d549f74371e93f3bcd39aa42.zip); compare with diff HEAD~1..HEAD.

**Recommended action:** Review the diff of the failing spec/page object; propose a minimal patch on a branch; prove pass after fix. — owner: QA automation engineer

**Status:** HYPOTHESIS_PENDING_REVIEW — requires human approval.