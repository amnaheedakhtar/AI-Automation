# Prompt & human-decision log

The handout requires **at least five** real examples showing how you challenged or corrected AI suggestions. Record genuine interactions only — fabricated evidence is an automatic NOT READY.

Good candidates from this project:
- AI-written locators you replaced (e.g. CSS class → `getByTestId` / role).
- A conditional `expect` the AI produced that you rewrote as a typed helper.
- An RCA rule you corrected after seeing a wrong classification (e.g. flaky test labelled as script defect).
- An AI RCA opinion you rejected, with the artifact that disproved it.
- A security issue you caught (e.g. workflow input inlined into a shell script).

## Template

### #1 — <short title>
- **Date / tool / model:**
- **Prompt (sanitised):**
- **AI output (summary):**
- **Problem found:**
- **What I changed and why:**
- **Evidence (file / commit / run):**
- **Decision:** accepted / modified / rejected — reviewer:

## Entries

### #1 — Price parser read "Rs. 500" as 0.5; RCA mislabelled one failure
- **Date / tool / model:** 2026-12-18 / Claude Code (VS Code) / Claude Opus 5.5
- **Prompt (sanitised):** "4 tests failed on GitHub Actions (AE-12 ×2, AE-15, AE-17) — find out why." CI artifact `qa-report-50247500325-1` provided.
- **AI output (summary):** Read each failure's `error-context.md` and the RCA summary. All four were one root cause in `parsePrice` (`src/utils/money.ts`): it deleted every character except digits and dots, so the dot in the `Rs.` prefix survived — `"Rs. 500"` → `".500"` → `0.5`. Proposed taking the first number in the text instead.
- **Problem found:**
  - Test-code defect, not a site defect. Evidence per test: AE-12 expected 0.5 × 4 = 2, cart `Rs. 2000` parsed as 0.2; AE-12 boundary expected 12.5, got 0.125; AE-15 same as AE-12 at its first cart check; AE-17 searched the invoice for `0.5` while it read "Your total purchase amount is 500".
  - Tests comparing two parsed prices (e.g. AE-11) passed by accident because both sides were wrong by the same factor.
  - RCA (deterministic mode) gave 3 failures **UNKNOWN 0.45** with a human-review flag — acceptable. It gave AE-17 **ENVIRONMENT_OR_NETWORK 0.8**, which is wrong: the true class is **TEST_SCRIPT_DEFECT**. The rules had no way to tell that a shared helper was at fault, because the defect was already present in the baseline commit, so "no src/test file changed" ruled out script defect.
  - Confirmed this was not the planted FI-01 fault (FI-01 edits `tests/ui/cart.spec.ts`, not `money.ts`).
- **What I changed and why:** `parsePrice` now matches `/\d[\d,]*(?:\.\d+)?/` and removes thousands commas: `"Rs. 500"` → 500, `"Rs. 1,500"` → 1500, text with no number still throws. Checked against those inputs; `npm run check` and the 9 RCA unit tests pass. Confirmed in CI: AE-12 ×2, AE-15 and AE-17 all passed in run https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100 (2026-12-24).
- **Process note:** this fix was pushed straight to `main`. On re-reading handout §13 (agent edits go to a separate branch), every later change went through a branch and a pull request.
- **Evidence (file / commit / run):** `src/utils/money.ts`; defect present in commit `78e6063`, fixed in `282dc55`; CI run https://github.com/amnaheedakhtar/AutomationAssignment/actions/runs/50247500325 (earlier repository, now private; available on request) (in the earlier repository, where this history was first pushed) (`reports/rca/rca-summary.md` in its artifact).
- **Decision:** accepted (fix committed and pushed on request, 2026-12-18) — reviewer: Naheed Akhtar

### #2 — Sequential CI batches: my design, adjusted by the AI
- **Date / tool / model:** 2026-12-23 / Claude Code (VS Code) / Claude Opus 5.5
- **Prompt (sanitised):** "What if we run the code in batches like Smoke -> P0 -> P1 -> P2, with one main worker doing them one after another, and some time delay in between?" Context: full CI runs failed intermittently while `@smoke`, `@P0`, `@P1`, `@P2` runs passed separately.
- **AI output (summary):** Agreed the idea fits handout §4 (restrained traffic) and does not disguise the browser. Proposed three changes to my plan: (1) smoke overlaps P0/P1 (6 of 7 smoke tests are P0, 1 is P1), so later batches exclude `@smoke` and each test runs once; (2) each batch would overwrite the previous report, so each writes a blob report and `playwright merge-reports` combines them for the RCA; (3) the pause belongs in the workflow, not in test code, because §4 forbids fixed sleeps in tests. Added a smoke gate (later batches skipped if smoke fails) and a 60-minute job limit.
- **Problem found:** During its own local trial the AI found the merged report used `ui/…` paths instead of `tests/ui/…`, which would stop the RCA matching failing files to the diff. Fixed by setting `testDir: './tests'` in `playwright.merge.config.ts` before committing.
- **What I changed and why:** Accepted the modified design. Verified that the batches cover all 48 tests with no duplicates, `npm run check` passes, and the pause script rejects non-numeric input.
- **Evidence (file / commit / run):** `.github/workflows/playwright.yml`, `playwright.merge.config.ts`, `tools/ci/pause.sh`; commit `d843830`; full batched run https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100: 45 passed, 1 flaky, 2 skipped.
- **Decision:** modified (my proposal + AI adjustments), merged via PR — reviewer: Naheed Akhtar

### #3 — Questioned the AI's worker count against the handout
- **Date / tool / model:** 2026-12-23 / Claude Code (VS Code) / Claude Opus 5.5
- **Prompt (sanitised):** "Did you change the worker to 1?" then "But does my document allow me to use 2 workers?"
- **AI output (summary):** CI was set to `PW_WORKERS: '1'`; local default stays 2 (`config/env.ts`). Quoted handout §4: it asks for a "low worker count" and allows safe parallelism (isolated users, per-worker fixtures), but sets no number, so 1 and 2 both comply.
- **Problem found:** None in the code. I wanted the choice justified by the handout rather than taken on trust.
- **What I changed and why:** Kept 1 worker in CI and 2 locally. Reason: 1 worker is the only CI setting that produced fully green runs, and it is the most defensible reading of "restrained traffic". Documented in `README.md` (Limitations) and `docs/test-strategy.md`.
- **Evidence (file / commit / run):** `.github/workflows/playwright.yml` (`PW_WORKERS: '1'`), `config/env.ts`; commit `d843830`.
- **Decision:** accepted — reviewer: Naheed Akhtar

### #4 — Rejected the RCA's runner-up hypothesis in FI-01
- **Date / tool / model:** 2026-12-24 / Claude Code (VS Code) / Claude Opus 5.5; RCA in deterministic mode (no model)
- **Prompt (sanitised):** "before report downloaded" — review the FI-01 RCA for PR run 51605880321.
- **AI output (summary):** RCA classified AE-12 as `TEST_SCRIPT_DEFECT` 0.75 (expected 2500, received 2000, failing line `tests/ui/cart.spec.ts:35` changed in the diff). Confidence was cut from 0.85 because `ENVIRONMENT_OR_NETWORK` scored 0.8 as a close competitor.
- **Problem found:** The 0.8 rested on a single first-party request failure, `GET /get_product_picture/1 -> net::ERR_ABORTED`: an image the browser dropped while navigating. It cannot affect a cart total. Rule weakness: any first-party request failure scores 0.8, whatever its type or relevance.
- **What I changed and why:** Accepted the main verdict and rejected the runner-up in the FI-01 evidence record. Approved the minimal fix (revert `b0c4675`). Rule fix made in `6fbb76d` (2026-12-24): failed image/font/style requests are ignored; replaying this run's bundle now gives `TEST_SCRIPT_DEFECT` 0.85 with no competitor.
- **Evidence (file / commit / run):** `docs/fault-injection.md` (FI-01); fault `92d5f30`, fix `b0c4675`; before https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51605880321, after https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100.
- **Decision:** accepted `TEST_SCRIPT_DEFECT`, rejected `ENVIRONMENT_OR_NETWORK` runner-up — reviewer: Naheed Akhtar

### #5 — RCA labels a blocked site as a UI change
- **Date / tool / model:** 2026-12-24 / Claude Code (VS Code) / Claude Opus 5.5; RCA in deterministic mode (no model)
- **Prompt (sanitised):** Three smoke runs reported: "First run: Pass. Second run: Fail. Third run: Pass."
- **AI output (summary):** Triage of run 51615726528: all 7 smoke tests failed on both attempts; API calls got HTTP 403 with an empty body, UI page loads got `GET /products -> 403`, screenshots are blank. The same commit `eb8a23f` passed 4 minutes before and 2 minutes after. Cause: the site refused that CI runner (`ENVIRONMENT_OR_NETWORK`).
- **Problem found:** The RCA got 3 of 7 right (API-1, API-7, AE-02 as `ENVIRONMENT_OR_NETWORK` 0.55) and 4 wrong: AE-06, AE-07, AE-11, AE-12 as `LOCATOR_OR_UI_CHANGE` 0.6, although the page never loaded. The rules score 5xx responses and failed requests but not a 403 on the main page, and do not recognise the site's verification or "queue full" pages. The same mislabel occurred on 2026-12-23 when the verification page blocked a run.
- **What I changed and why:** Rejected the `LOCATOR_OR_UI_CHANGE` labels and recorded the run as a triaged site block in `docs/scorecard.md`, so the smoke stability gate is met by "document and triage" rather than ignored. Rule fix made in `6fbb76d` (2026-12-24): 403/429/503 on a page or API and the site's verification / "queue full" pages score `ENVIRONMENT_OR_NETWORK` 0.9 and rule out `LOCATOR_OR_UI_CHANGE`. Replaying this run's bundle now gives 7 / 7 `ENVIRONMENT_OR_NETWORK` 0.9. Not fixable for the 2026-12-23 verification-page run: that page came back as HTTP 200 and old evidence has no page marker; the fixture records one from now on.
- **Evidence (file / commit / run):** `docs/scorecard.md` (smoke run 2 triage), `docs/assumptions-log.md` row 12; run https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51615726528; passes on the same commit https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51615336658, https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51616354838, https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51616909962.
- **Decision:** rejected 4 of 7 classifications; rule fix made in `6fbb76d` — reviewer: Naheed Akhtar

### #6 — Submission pack: fill remaining docs from real evidence only
- **Date / tool / model:** 2026-12-24 / Claude Code (VS Code) / Claude Opus 5.5
- **Prompt (sanitised):** "Please do everything remaining in new branch i will create one pull request for all"
- **AI output (summary):** Copied the original RCA output of three CI runs (FI-01, FI-02, full run 51607053100) into `docs/rca-evidence/`. Filled assumptions rows 1–4 and 7–10, recorded the actual model choice and usage in `ai-policy.md`, added the batched CI flow to `architecture.md`, filled time-to-triage in the scorecard from report and commit timestamps, and linked all documents from the README.
- **Problem found / risk:** Empty rows invite guesses. Each assumption row cites the passing assertion that supports it, and says what was **not** checked (HTTP status of API error cases, the consent banner, CSS uppercase, `#Kids`). Ads and consent are written down as policy or "not observed", not as confirmed. Time to triage is measured from report end time to commit time, because the time the report was read was not logged. The RCA reports are kept as produced by the pre-`6fbb76d` rules, and the replay results are listed beside them, not swapped in.
- **Evidence (file / commit / run):** branch `docs/submission-pack`; runs 51605880321, 51611749555, 51607053100; `npm run check` and 22 / 22 RCA/security tests pass locally.
- **Decision:** approved by merging PR #8 (`914828c`) — reviewer: Naheed Akhtar

### #7 — FI-03: right verdict, but only because of the label
- **Date / tool / model:** 2026-12-28 / Claude Code (VS Code) / Claude Opus 5.5; RCA in deterministic mode (no model)
- **Prompt (sanitised):** "Please let's do FI-03", then "what is actual answer?"
- **AI output (summary):** The CI form could not repeat a test or change the FI-03 delay, so the AI added two checked inputs (`repeat_each` 1–5, `fi03_delay_ms` 0–20000; PR #14). Fault run: 3 / 3 failed at the same assertion after about 12 s; RCA `TIMING_OR_FLAKINESS` 0.8 on all three. Isolation run with a 3 s delay: 3 / 3 passed.
- **Problem found:** The runner-up `LOCATOR_OR_UI_CHANGE` 0.6 is wrong: the same locator finds the modal when the response is faster. The verdict depends on the FI-03 annotation; the evidence bundle does not show that the add-to-cart response was still pending, so a real, unlabelled slowdown would probably be labelled a locator problem.
- **What I changed and why:** Asked for the actual answer before deciding, then accepted `TIMING_OR_FLAKINESS` on the evidence: we injected the delay, and changing only the delay makes the test pass. Rejected the runner-up. Recorded the label dependency as a known gap instead of hiding it; recording pending requests at failure time is a possible later fix.
- **Evidence (file / commit / run):** `docs/fault-injection.md` (FI-03), `docs/rca-evidence/fi-03-timing-fault/`; commit `4f9608b`; fault run https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52357329897, isolation run https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52358151148.
- **Decision:** accepted `TIMING_OR_FLAKINESS` (test-controlled), rejected `LOCATOR_OR_UI_CHANGE` — reviewer: Naheed Akhtar

### #8 — First AI-assisted RCA run: fixing the request, the key, then reviewing the AI
- **Date / tool / model:** 2026-12-28 to 2026-12-29 / Claude Code (VS Code) / Claude Opus 5.5; RCA model `claude-sonnet-5-5`
- **Prompt (sanitised):** "guide me in AI_API_KEY", then "Done new run at: …52469643330"
- **AI output (summary):** Before any key was added, the assistant found that the request would fail: `temperature: 0` is rejected by current Claude models, and `max_tokens` 900 left no room for thinking. Fixed in PR #13 (official SDK, effort low, `max_tokens` 4000, refusal fallback, token counts in `audit.jsonl`). First keyed run 52467542328: `401` on all 3 calls (the key was not a valid Console API key); RCA fell back to the rules. After a new Console key, run 52469643330: 3 / 3 AI opinions `TIMING_OR_FLAKINESS` 0.72, agreeing with the rules (0.80 → 0.85), median 5.9 s, about $0.012 per call.
- **Problem found:** The AI, like the rules, relied on the FI-03 label. Its recommended action suggested raising the expect timeout, which §13 does not allow without evidence; the rules' "expected failure, no fix" action stands. The saved prompt and reply files are overwritten between repeats (only the last pair is kept; `audit.jsonl` has all 3 calls).
- **What I changed and why:** Accepted the AI opinion as `TIMING_OR_FLAKINESS`. Recorded agreement, latency and cost in the scorecard from `audit.jsonl`, not estimates. Kept the 401 run as evidence that an AI failure does not change the result.
- **Evidence (file / commit / run):** `docs/rca-evidence/fi-03-ai-run/` (report, `audit.jsonl`, sanitised prompt and reply); PR #13 (`75ee9bb`); runs https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52467542328 and https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52469643330.
- **Decision:** AI opinion accepted as `TIMING_OR_FLAKINESS` — reviewer: Naheed Akhtar

### #9 — Closing the gaps found in the self-review
- **Date / tool / model:** 2026-12-29 / Claude Code (VS Code) / Claude Opus 5.5; no RCA model calls
- **Prompt (sanitised):** "Please do all tasks once to complete my score from 86 to 90"
- **AI output (summary):** (1) The fixture now records requests still waiting at failure time (`pendingRequests`); a first-party request pending ≥ 5 s plus a timeout gives `TIMING_OR_FLAKINESS` 0.75 without any FI label, and the locator hypothesis is blocked. (2) The 20-call AI budget was only documented; it is now enforced (`MAX_AI_CALLS`, `aiCallPlan`). (3) The merge of rules and AI opinion was moved into a pure function and tested with simulated replies, clearly labelled as such. (4) A quality step (`npm run report:quality`) writes pass rate, flaky rate, RCA agreement, AI latency and cost, and a release hint into the CI summary. (5) Prompt and reply files are numbered per repeat. (6) `protect-main` ruleset recorded. (7) Presentation outline added.
- **Problem found / risk:** The pending-request capture cannot be checked locally (the site blocks local runs); the old FI-03 bundles have no `pendingRequests`, so their replay still shows the locator runner-up. Simulated AI replies prove the merge rules, not the model's quality. The release hint is advice only; the reviewer still decides.
- **Evidence (file / commit / run):** branch `feat/score-improvements`; `npm run check` passes; 36 / 36 RCA unit tests; replay of the 5 committed bundles gives the documented verdicts; quality step on the real AI artifact of run 52469643330 gives 3 / 3 agreement, median 5903 ms, $0.0351. To confirm after merge: a new FI-03 run with the pending-request evidence.
- **Decision:** approved by merging PR #17 (`d4929bc`); pending-request evidence then confirmed in CI (entry #10) — reviewer: Naheed Akhtar

### #10 — AI runs on all three faults; FI-03 without depending on its label
- **Date / tool / model:** 2026-12-29 / Claude Code (VS Code) / Claude Opus 5.5; RCA model `claude-sonnet-5-5`
- **Prompt (sanitised):** "FI-02 RUN: …52501751493 FI-03 RUN: …52502804586", then "update the FI-01 branch" and "FI-01 run done: …52504414212"
- **AI output (summary):** Read both downloaded reports. FI-02: rules and AI both `ENVIRONMENT_OR_NETWORK` 0.8, merged 0.85, 5.1 s, $0.0115. FI-03: the new evidence shows `GET /add_to_cart/1` still waiting after 10.1 s; `LOCATOR_OR_UI_CHANGE` fell from 0.6 to 0; rules and AI both `TIMING_OR_FLAKINESS` 0.8, merged 0.85, 5.5 s, $0.0120. Replayed the FI-03 bundle with the label removed: `TIMING_OR_FLAKINESS` 0.75, locator 0. FI-01: the old fault branch already held the fix and was merged, so updating it would have removed the fault; instead made `fault/fi-01-ai-run` from `main` with `92d5f30` re-applied as the newest commit (the RCA diffs against `HEAD~1`). The first attempt ran on `main` by mistake and passed (52503959894, kept as the control). Fault run: rules `TEST_SCRIPT_DEFECT` 0.85 with no competitor, AI agrees at 0.7, merged 0.9, 6.3 s, $0.0123. Agreement now 6 / 6.
- **Problem found / risk:** The FI-02 AI opinion suggested the assertion might be wrong if the test were meant to check graceful handling; checked the spec: the test is meant to fail when the modal does not appear, so the caveat does not apply. Agreement is now 6 / 6, but all on known injected faults; it says nothing yet about real, unlabelled failures. A request that finishes just before the timeout is not recorded as pending.
- **Evidence (file / commit / run):** `docs/rca-evidence/fi-01-ai-run/`, `docs/rca-evidence/fi-02-ai-run/`, `docs/rca-evidence/fi-03-pending-evidence/`; runs https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52501751493 and https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52502804586 (commit `d4929bc`), https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52504414212 (commit `4977288`), control https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52503959894.
- **Decision:** accepted FI-02 AI opinion `ENVIRONMENT_OR_NETWORK` and FI-03 `TIMING_OR_FLAKINESS`, 2026-12-29 — reviewer: Naheed Akhtar; FI-01 AI opinion accepted as `TEST_SCRIPT_DEFECT`
