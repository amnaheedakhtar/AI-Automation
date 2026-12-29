# Controlled fault-injection exercises

Faults are injected only on dedicated branches or inside the local browser context (route interception). The public site is never affected. **Injected behaviour is never reported as a real product defect.**

## FI-01 — script fault (required)
**Change:** AE-12 expected total uses `CART_QUANTITY + 1` on branch `fault/fi-01-wrong-cart-total`.
```bash
bash tools/fault-injection/fi-01-create-branch.sh
npx playwright test tests/ui/cart.spec.ts -g "AE-12 quantity" --project=ui --retries=0
npm run rca
```
**Expected RCA:** `TEST_SCRIPT_DEFECT` (value mismatch + failing spec in commit diff), confidence ≈ 0.85.
**Fix:** `git revert HEAD` (minimal patch) → rerun → pass. Push branch and open a PR so CI shows before/after.

## FI-02 — network fault (required)
**Change:** `page.route(/add_to_cart/, abort)` inside the test context only.
```bash
npm run fi:02
npm run rca
```
**Expected RCA:** `ENVIRONMENT_OR_NETWORK` (test-controlled); evidence shows first-party request failure `GET /add_to_cart/<id> -> net::ERR_FAILED`; PRODUCT_DEFECT score forced to 0.

## FI-03 — timing fault (stretch)
**Change:** interceptor delays `/add_to_cart` by 12 s (> 10 s expect timeout). No sleeps in the test.
```bash
npm run fi:03 -- --repeat-each=3                        # locally
FI03_DELAY_MS=3000 npm run fi:03 -- --repeat-each=3     # isolation check
npm run rca
```
In CI: **Run workflow** with `fault_injection: FI-03`, `repeat_each: 3` (fault run), then again with `fi03_delay_ms: 3000` (isolation run).
**Expected RCA:** `TIMING_OR_FLAKINESS`; show 3/3 reproduction; set `FI03_DELAY_MS=3000` to show it passes when within the timeout (synchronisation isolated).

---

## Evidence record (fill in from real runs — do not invent values)

### FI-01
| Item | Value |
|---|---|
| Branch / injection commit | `fault/fi-01-wrong-cart-total` / `92d5f30` (AE-12 expects `CART_QUANTITY + 1`, `tests/ui/cart.spec.ts:35`) |
| Before run (link / local report) | https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51605880321 (PR run, artifact `qa-report-51605880321-1`): 15 passed, 1 failed (AE-12), 0 flaky; later batches skipped by the smoke gate as designed |
| RCA classification + confidence | `TEST_SCRIPT_DEFECT`, 0.75 (rule score 0.85, minus 0.1 for `CLOSE_COMPETING_HYPOTHESIS`). Symptom: expected 2500, received 2000. Changed files: `tests/ui/cart.spec.ts` only. Failed on both attempts. PRODUCT_DEFECT scored 0 |
| AI hypothesis (if enabled) | First run: not enabled (PR runs get no `AI_API_KEY`). AI-assisted re-run [52504414212](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52504414212), 2026-12-29: branch `fault/fi-01-ai-run` = `main` (`d4929bc`) plus the same fault re-applied as the newest commit (`4977288`, cherry-pick of `92d5f30`), manual run with `grep: @AE-12`. Result: 1 passed, 1 failed (AE-12 line 35, expected 2500, received 2000, both attempts). Rules `TEST_SCRIPT_DEFECT` 0.85 with **no close competitor** (the image-request runner-up is gone since `6fbb76d`); `claude-sonnet-5-5` gave `TEST_SCRIPT_DEFECT` 0.7, agreeing (merged 0.9); 6.3 s, about $0.012. Reasoning: same failure on both attempts, the failing spec is the only changed file, font failures are noise, no HTTP errors; it noted 2500 vs 2000 fits a quantity mismatch (500 × 5 vs 500 × 4) and that it had not seen the diff. Review notes: correct, and it did not overstate certainty. The quality summary says HOLD and counts this as a real failure, because FI-01 is a code change with no fault-injection label: right behaviour, a person must decide. Control: a manual run on `main` the same day ([52503959894](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52503959894)) passed. Files: [`rca-evidence/fi-01-ai-run/`](rca-evidence/fi-01-ai-run/). Human decision 2026-12-29: AI opinion accepted as `TEST_SCRIPT_DEFECT`. Reviewer: Naheed Akhtar |
| My rebuttal / checks performed | Checks (AI-assisted review of the artifact): the site's total 500 × 4 = 2000 is correct; the test expected 500 × 5; the failing line is the injected line. Runner-up `ENVIRONMENT_OR_NETWORK` 0.8 rests on one aborted first-party request, `GET /get_product_picture/1 -> net::ERR_ABORTED` (an image), which cannot affect the cart total: rule weakness, any first-party failure scores 0.8. Reviewer's rebuttal: I agree with TEST_SCRIPT_DEFECT. The site behaved correctly (4 items at Rs. 500 = Rs. 2000) and the only change in the diff is the expected value in the test. I reject the runner-up ENVIRONMENT_OR_NETWORK: an aborted product image request cannot change a cart total, and the same failure repeated on retry, so it is not a network blip. The fix is the minimal revert of 92d5f30, and the after run proves it. |
| Human decision (accept / reject) + date | Accepted `TEST_SCRIPT_DEFECT`, 2026-12-24. Reviewer: Naheed Akhtar |
| Fix commit | `b0c4675` (revert of `92d5f30`) |
| After run (pass) | https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100 (PR run, artifact `qa-report-51607053100-1`): 45 passed, 0 failed, 1 flaky, 2 skipped, 463 s. Both AE-12 tests passed on the first attempt. Flaky AE-14 is unrelated to FI-01: `/view_cart` and product images returned 503 on the first attempt, passed on retry; RCA `ENVIRONMENT_OR_NETWORK` 0.7 |

### FI-02
| Item | Value |
|---|---|
| Command / commit | Manual run (`workflow_dispatch`, `fault_injection: FI-02`) on `main`, commit `55a6aea`: https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51611749555 (artifact `qa-report-51611749555-1`). 1 test, failed on its single attempt (project has no retries) |
| Network evidence (from rca-summary.md) | `request-failure(first-party): GET https://automationexercise.com/add_to_cart/1 -> net::ERR_FAILED`, the request aborted by `page.route` in the test. No first-party HTTP errors (no 503). Symptom: `#cartModal` stayed hidden after Add to cart (`src/pages/ProductsPage.ts:65`) |
| RCA classification + confidence | `ENVIRONMENT_OR_NETWORK`, 0.8, no flags. Report states "Injected fault: FI-02 (test-controlled; not a product defect)". PRODUCT_DEFECT 0, LOCATOR_OR_UI_CHANGE 0 (missing modal explained by the failed request), TEST_SCRIPT_DEFECT 0 (no test/src change) |
| AI hypothesis (if enabled) | First run: not enabled (no `AI_API_KEY` configured). AI-assisted re-run [52501751493](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52501751493) on `main`, commit `d4929bc`, 2026-12-29 (1 test, failed as intended): `claude-sonnet-5-5` gave `ENVIRONMENT_OR_NETWORK` 0.8, agreeing with the rules (merged 0.8 → 0.85); 5.1 s, about $0.012. Reasoning: FI-02 annotation; the first-party `add_to_cart/1` request failed with `net::ERR_FAILED`, so the modal never appeared; fonts, three 503 product images and a blocked-by-client console error are page noise. Review note: it raised a caveat that the test might be meant to check graceful handling, which would make the assertion wrong (`TEST_SCRIPT_DEFECT`); it said it could not see the spec. The spec asserts the cart modal on purpose, so the failure is the intended symptom of the injected abort. The rules' action ("expected failure, no fix") stands. Files: [`rca-evidence/fi-02-ai-run/`](rca-evidence/fi-02-ai-run/). Human decision 2026-12-29: AI opinion accepted as `ENVIRONMENT_OR_NETWORK` (test-controlled). Reviewer: Naheed Akhtar |
| My rebuttal / checks performed | Checks (AI-assisted review of the artifact): failure screenshot shows the real products page loaded normally (Blue Top, Rs. 500, Add to cart button), so the site was healthy and no bot-check or 503 page was involved; the only first-party failure is the intentionally aborted request. Weakness: the recommended action ("re-run when the site/network is healthy", owner CI/infra) is generic; for a test-controlled fault the right action is "expected failure, no fix needed". Reviewer's rebuttal: I agree with ENVIRONMENT_OR_NETWORK (test-controlled). The products page loaded normally, so the site itself was healthy; the only first-party failure is the add_to_cart request that the test aborts on purpose, and that alone explains why the cart modal never appeared. PRODUCT_DEFECT was correctly ruled out. I do not accept the recommended action as written: this is an expected failure of an injected fault, so no fix and no re-run are needed. The control run (51612744168) shows the same add-to-cart flow passes when nothing is blocked. |
| Human decision + date | Accepted `ENVIRONMENT_OR_NETWORK` (test-controlled), 2026-12-24. Reviewer: Naheed Akhtar |
| Control run without injection (pass) | Manual run with `grep: @AE-11`, no fault injection: https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51612744168 (passed) |

### FI-03 (stretch)
| Item | Value |
|---|---|
| Command / commit | Manual run (`workflow_dispatch`, `fault_injection: FI-03`, `repeat_each: 3`, `fi03_delay_ms: 12000`) on `main`, commit `4f9608b`: https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52357329897 (artifact `qa-report-52357329897-1`). The delay is added inside the test's own `page.route` interceptor; the test itself has no sleeps |
| Repeat count / reproducibility | **3 / 3 failed**, retries 0. Each attempt failed at the same assertion, `FI-03 modal within default expect timeout` (`tests/fault-injection/network-and-timing.spec.ts:40`, expected visible, received hidden), after 12.2–12.5 s, which matches the 12 s injected delay against the 10 s expect timeout |
| Timing evidence (from rca-summary.md) | Failure screenshot shows the products page loaded normally (Blue Top, Rs. 500, Add to cart clicked; no cart modal). No first-party request failures or HTTP errors. Only 3 third-party Google Fonts requests failed (`mixed-content`), which RCA ignored as page noise |
| RCA classification + confidence | `TIMING_OR_FLAKINESS`, 0.8, on all 3 attempts, no flags. Report states "Injected fault: FI-03 (test-controlled; not a product defect)". Runner-up `LOCATOR_OR_UI_CHANGE` 0.6; `ENVIRONMENT_OR_NETWORK`, `TEST_SCRIPT_DEFECT` and `PRODUCT_DEFECT` 0. Recommended action: "Expected failure… no fix and no re-run needed". Files: [`rca-evidence/fi-03-timing-fault/`](rca-evidence/fi-03-timing-fault/) |
| AI hypothesis (if enabled) | First run: not enabled. AI-assisted re-run [52469643330](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52469643330) (same commit, 3 / 3 failed): `claude-sonnet-5-5` gave `TIMING_OR_FLAKINESS` 0.72 on all 3, agreeing with the rules (merged confidence 0.85). Reasoning: FI-03 annotation, modal hidden for the full 10 s, font errors are noise, no code change; it lowered its own confidence because it could not inspect the trace. Review notes: like the rules, it relied on the FI-03 label; its recommended action suggested raising the expect timeout, which §13 does not allow without evidence (it also said to treat an intended failure as expected). The rules' action ("expected failure, no fix") stands, as the merge rules keep it. Human decision 2026-12-29: AI opinion accepted as `TIMING_OR_FLAKINESS`. Reviewer: Naheed Akhtar |
| My rebuttal / checks performed | I agree with `TIMING_OR_FLAKINESS` (test-controlled). The fault reproduces every time at the same line, after the injected delay. The isolation run below changes only the delay and passes 3 / 3, so the cart modal, the locator and the site all work: the only cause is the response arriving after the 10 s wait. I reject the runner-up `LOCATOR_OR_UI_CHANGE` 0.6, because the same locator finds the modal when the response is faster. Weakness: the verdict rests on the FI-03 annotation. The evidence bundle does not record that the add-to-cart response was still pending when the assertion failed, so a real, unannotated slowdown would most likely be classified `LOCATOR_OR_UI_CHANGE` 0.6. Improvement: implemented 2026-12-29 (branch `feat/score-improvements`): the fixture now records requests still pending at failure time, and a first-party request pending ≥ 5 s scores `TIMING_OR_FLAKINESS` 0.75 and rules out the locator hypothesis without the label (offline tests). **Confirmed in CI** by run [52502804586](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52502804586) (`main`, commit `d4929bc`, AI on): the evidence now shows `pending-request: GET https://automationexercise.com/add_to_cart/1 still waiting for a response after 10.1 s`; `LOCATOR_OR_UI_CHANGE` drops from 0.6 to 0; rules `TIMING_OR_FLAKINESS` 0.8, AI `TIMING_OR_FLAKINESS` 0.8 (agrees, it also cited the pending request), merged 0.85. Replaying the same bundle with the FI-03 label removed gives `TIMING_OR_FLAKINESS` 0.75 with the locator hypothesis at 0, so the verdict no longer depends on the label. Files: [`rca-evidence/fi-03-pending-evidence/`](rca-evidence/fi-03-pending-evidence/). Human decision 2026-12-29: accepted as `TIMING_OR_FLAKINESS` (test-controlled), verdict confirmed without depending on the label. Reviewer: Naheed Akhtar |
| Human decision + date | Accepted `TIMING_OR_FLAKINESS` (test-controlled); runner-up `LOCATOR_OR_UI_CHANGE` rejected. 2026-12-28. Reviewer: Naheed Akhtar |
| Isolation result (`fi03_delay_ms: 3000`) | https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52358151148: **3 / 3 passed** (5.6–5.8 s each), same commit and test, only the delay changed. Synchronisation issue isolated to the response time |
