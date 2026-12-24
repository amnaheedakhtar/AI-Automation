# RCA evidence packages

The RCA output of three real CI runs, copied unchanged from each run's `rca-report` artifact (`reports/rca/`). Each folder holds:

- `bundle.json`: the evidence the collector built (error text, step, sanitised URLs, HTTP errors, request failures, changed files);
- `rca-report.json`: the classification, hypotheses, evidence for and against, and recommended action;
- `rca-summary.md`: the same in readable form (also shown in the GitHub job summary).

| Folder | CI run | What it shows | RCA verdict at the time | Reviewer decision |
|---|---|---|---|---|
| `fi-01-injected-failure/` | [51605880321](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51605880321) (PR #1, before fix) | FI-01: wrong expected cart total injected into AE-12 | `TEST_SCRIPT_DEFECT` 0.75, close competing hypothesis `ENVIRONMENT_OR_NETWORK` 0.8 | Accepted as `TEST_SCRIPT_DEFECT`; fixed in `b0c4675` |
| `fi-02-injected-failure/` | [51611749555](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51611749555) (manual, `fault_injection: FI-02`) | FI-02: add-to-cart request aborted by the test | `ENVIRONMENT_OR_NETWORK` 0.8 | Accepted; control run [51612744168](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51612744168) passed |
| `normal-run/` | [51607053100](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/51607053100) (PR #1, after fix, full suite) | 45 passed, 1 flaky (AE-14), 2 skipped | AE-14 `ENVIRONMENT_OR_NETWORK` 0.7 (HTTP 503 on first attempt, passed on retry) | Recorded as flaky in `traceability.csv`; no code change |

The full write-ups are in [`../fault-injection.md`](../fault-injection.md) and [`../scorecard.md`](../scorecard.md).

## Notes

- **Commit IDs in the summaries:** the two pull-request runs show `9fbe559` and `26610f5`. These are temporary merge commits GitHub makes when it tests a PR branch merged into `main`, so they are not in the branch history. The FI-02 manual run shows `55a6aea`, which is the `main` commit it ran on.
- **Mode:** all three ran in deterministic mode (no `AI_API_KEY` configured), so no model was called and there is no AI opinion in them. See [`../ai-policy.md`](../ai-policy.md).
- **Rules version:** these reports were produced by the RCA rules from before `6fbb76d`. They are kept as the original evidence and were not regenerated. Replaying the same bundles through the current rules gives:
  - FI-01: `TEST_SCRIPT_DEFECT` 0.85, no close competitor. A blocked product image is now treated as static-asset noise.
  - FI-02: unchanged, `ENVIRONMENT_OR_NETWORK` 0.8.
  - AE-14: `ENVIRONMENT_OR_NETWORK` 0.9, from the HTTP 503 site block.
- **Privacy check before commit:** scanned for emails, card-like numbers, secrets and personal names; none found. The file paths in the stack traces are GitHub runner paths (`/home/runner/work/...`).
