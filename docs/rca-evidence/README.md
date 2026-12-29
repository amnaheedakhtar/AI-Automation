# RCA evidence packages

The RCA output of eight real CI runs, copied unchanged from each run's `rca-report` artifact (`reports/rca/`). Each folder holds:

- `bundle.json`: the evidence the collector built (error text, step, sanitised URLs, HTTP errors, request failures, changed files);
- `rca-report.json`: the classification, hypotheses, evidence for and against, and recommended action;
- `rca-summary.md`: the same in readable form (also shown in the GitHub job summary).

| Folder | CI run | What it shows | RCA verdict at the time | Reviewer decision |
|---|---|---|---|---|
| `fi-01-injected-failure/` | [51605880321](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51605880321) (PR #1, before fix) | FI-01: wrong expected cart total injected into AE-12 | `TEST_SCRIPT_DEFECT` 0.75, close competing hypothesis `ENVIRONMENT_OR_NETWORK` 0.8 | Accepted as `TEST_SCRIPT_DEFECT`; fixed in `b0c4675` |
| `fi-01-ai-run/` | [52504414212](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52504414212) (manual, branch `fault/fi-01-ai-run`, `grep: @AE-12`, `AI_API_KEY` set, commit `4977288`) | FI-01 fault re-applied on current `main`. Also holds `audit.jsonl`, `prompts/` and `quality-summary.md` | Rules `TEST_SCRIPT_DEFECT` 0.85, no competitor + AI `TEST_SCRIPT_DEFECT` 0.7 (agrees) → 0.9 | Accepted (2026-12-29) |
| `fi-02-injected-failure/` | [51611749555](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51611749555) (manual, `fault_injection: FI-02`) | FI-02: add-to-cart request aborted by the test | `ENVIRONMENT_OR_NETWORK` 0.8 | Accepted; control run [51612744168](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51612744168) passed |
| `fi-03-timing-fault/` | [52357329897](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52357329897) (manual, `fault_injection: FI-03`, `repeat_each: 3`) | FI-03: add-to-cart response delayed 12 s by the test; 3 / 3 failed | `TIMING_OR_FLAKINESS` 0.8 on all 3 attempts; runner-up `LOCATOR_OR_UI_CHANGE` 0.6 | Accepted; runner-up rejected. Isolation run [52358151148](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52358151148) with a 3 s delay passed 3 / 3 |
| `fi-03-ai-run/` | [52469643330](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52469643330) (manual, `fault_injection: FI-03`, `repeat_each: 3`, `AI_API_KEY` set) | First AI-assisted run. Also holds `audit.jsonl` and the sanitised prompt and reply in `prompts/` | Rules `TIMING_OR_FLAKINESS` 0.8 + AI `TIMING_OR_FLAKINESS` 0.72 (agrees) → 0.85 | AI opinion accepted |
| `fi-02-ai-run/` | [52501751493](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52501751493) (manual, `fault_injection: FI-02`, `AI_API_KEY` set, commit `d4929bc`) | FI-02 with the AI second opinion. Also holds `audit.jsonl`, `prompts/` and `quality-summary.md` | Rules `ENVIRONMENT_OR_NETWORK` 0.8 + AI `ENVIRONMENT_OR_NETWORK` 0.8 (agrees) → 0.85 | Accepted (2026-12-29) |
| `fi-03-pending-evidence/` | [52502804586](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52502804586) (manual, `fault_injection: FI-03`, `AI_API_KEY` set, commit `d4929bc`) | First run with pending-request evidence: `GET /add_to_cart/1` still waiting after 10.1 s. Also holds `audit.jsonl`, `prompts/` and `quality-summary.md` | Rules `TIMING_OR_FLAKINESS` 0.8, `LOCATOR_OR_UI_CHANGE` now 0 + AI `TIMING_OR_FLAKINESS` 0.8 (agrees) → 0.85. Replayed with the FI-03 label removed: `TIMING_OR_FLAKINESS` 0.75, locator 0 | Accepted (2026-12-29) |
| `normal-run/` | [51607053100](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100) (PR #1, after fix, full suite) | 45 passed, 1 flaky (AE-14), 2 skipped | AE-14 `ENVIRONMENT_OR_NETWORK` 0.7 (HTTP 503 on first attempt, passed on retry) | Recorded as flaky in `traceability.csv`; no code change |

The full write-ups are in [`../fault-injection.md`](../fault-injection.md) and [`../scorecard.md`](../scorecard.md).

## Notes

- **Commit IDs in the summaries:** the two pull-request runs show `9fbe559` and `26610f5`. These are temporary merge commits GitHub makes when it tests a PR branch merged into `main`, so they are not in the branch history. The FI-02 manual run shows `55a6aea`, which is the `main` commit it ran on.
- **Mode:** `fi-03-ai-run/`, `fi-01-ai-run/`, `fi-02-ai-run/` and `fi-03-pending-evidence/` are AI-assisted (the last three ran single repeats, after per-repeat file names were added). The prompt and reply files are named per test, so with `repeat_each: 3` only the last pair is kept; `audit.jsonl` records all 3 calls. The other four folders ran in deterministic mode (no `AI_API_KEY` configured), so no model was called and there is no AI opinion in them. See [`../ai-policy.md`](../ai-policy.md).
- **Rules version:** the FI-03 report comes from the current rules (commit `4f9608b`). The other three reports were produced by the RCA rules from before `6fbb76d`. They are kept as the original evidence and were not regenerated. Replaying the same bundles through the current rules gives:
  - FI-01: `TEST_SCRIPT_DEFECT` 0.85, no close competitor. A blocked product image is now treated as static-asset noise.
  - FI-02: unchanged, `ENVIRONMENT_OR_NETWORK` 0.8.
  - AE-14: `ENVIRONMENT_OR_NETWORK` 0.9, from the HTTP 503 site block.
- **Privacy check before commit:** scanned for emails, card-like numbers, secrets and personal names; none found. The file paths in the stack traces are GitHub runner paths (`/home/runner/work/...`).
