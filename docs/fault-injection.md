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
npm run fi:03 -- --repeat-each=3
npm run rca
```
**Expected RCA:** `TIMING_OR_FLAKINESS`; show 3/3 reproduction; set `FI03_DELAY_MS=3000` to show it passes when within the timeout (synchronisation isolated).

---

## Evidence record (fill in from real runs — do not invent values)

### FI-01
| Item | Value |
|---|---|
| Branch / injection commit | `fault/fi-01-wrong-cart-total` / `92d5f30` (AE-12 expects `CART_QUANTITY + 1`, `tests/ui/cart.spec.ts:35`) |
| Before run (link / local report) | https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51605880321 (PR run, artifact `qa-report-51605880321-1`): 15 passed, 1 failed (AE-12), 0 flaky; later batches skipped by the smoke gate as designed |
| RCA classification + confidence | `TEST_SCRIPT_DEFECT`, 0.75 (rule score 0.85, minus 0.1 for `CLOSE_COMPETING_HYPOTHESIS`). Symptom: expected 2500, received 2000. Changed files: `tests/ui/cart.spec.ts` only. Failed on both attempts. PRODUCT_DEFECT scored 0 |
| AI hypothesis (if enabled) | Not enabled: deterministic mode (PR runs get no `AI_API_KEY`) |
| My rebuttal / checks performed | Checks (AI-assisted review of the artifact): the site's total 500 × 4 = 2000 is correct; the test expected 500 × 5; the failing line is the injected line. Runner-up `ENVIRONMENT_OR_NETWORK` 0.8 rests on one aborted first-party request, `GET /get_product_picture/1 -> net::ERR_ABORTED` (an image), which cannot affect the cart total: rule weakness, any first-party failure scores 0.8. Reviewer's rebuttal: I agree with TEST_SCRIPT_DEFECT. The site behaved correctly (4 items at Rs. 500 = Rs. 2000) and the only change in the diff is the expected value in the test. I reject the runner-up ENVIRONMENT_OR_NETWORK: an aborted product image request cannot change a cart total, and the same failure repeated on retry, so it is not a network blip. The fix is the minimal revert of 92d5f30, and the after run proves it. |
| Human decision (accept / reject) + date | Accepted `TEST_SCRIPT_DEFECT`, 2026-12-24. Reviewer: Naheed Akhtar |
| Fix commit | `b0c4675` (revert of `92d5f30`) |
| After run (pass) | https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100 (PR run, artifact `qa-report-51607053100-1`): 45 passed, 0 failed, 1 flaky, 2 skipped, 463 s. Both AE-12 tests passed on the first attempt. Flaky AE-14 is unrelated to FI-01: `/view_cart` and product images returned 503 on the first attempt, passed on retry; RCA `ENVIRONMENT_OR_NETWORK` 0.7 |

### FI-02
| Item | Value |
|---|---|
| Command / commit | |
| Network evidence (from rca-summary.md) | |
| RCA classification + confidence | |
| AI hypothesis (if enabled) | |
| My rebuttal / checks performed | |
| Human decision + date | |
| Control run without injection (pass) | |

### FI-03 (optional)
| Item | Value |
|---|---|
| Repeat count / reproducibility | |
| RCA classification | |
| Isolation result (FI03_DELAY_MS=3000) | |
