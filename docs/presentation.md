# Final presentation (10 minutes)

Presenter: Naheed Akhtar. Each slide lists what to say and what to show from the repository or CI. Every number comes from a real run linked in [scorecard.md](scorecard.md).

| # | Slide | Time |
|---|---|---|
| 1 | Goal and scope | 0:45 |
| 2 | Architecture | 1:30 |
| 3 | Test design and coverage | 1:30 |
| 4 | CI on a public, rate-limited site | 1:00 |
| 5 | RCA agent: rules, AI second opinion, human gate | 2:00 |
| 6 | Fault-injection results | 1:30 |
| 7 | Security and governance | 0:45 |
| 8 | Metrics, limitations, next steps | 1:00 |

---

## 1. Goal and scope (0:45)
- **Say:** release-quality evidence for the critical journeys of a public shop (identity, catalogue, cart arithmetic, checkout, invoice), with every failure explained from evidence and reviewed by a human.
- **In scope:** 24 scenarios (AE-01…AE-24), UI + API + UI↔API consistency, CI, RCA, 3 fault injections. **Out of scope:** load, security testing, cross-browser, real payments.
- **Show:** [README.md](../README.md) "Results at a glance".

## 2. Architecture (1:30)
- **Say:** page objects + typed API client (zod) + isolated fixtures → Playwright tests → JSON/JUnit/HTML + trace → RCA collector → rules → optional AI → human review. CI: smoke gate, then P0 → P1 → P2 batches with 1 worker and pauses, merged reports, RCA, quality summary.
- **Show:** the two diagrams in [architecture.md](architecture.md).

## 3. Test design and coverage (1:30)
- **Say:** risk matrix drives P0/P1/P2; 25 UI/integration tests and 12 API tests (14 APIs, positive and negative). Oracles go beyond visibility: arithmetic on parsed prices, fixture vs UI addresses, UI list = API list, server state after delete.
- **Example:** AE-15 flagship journey: search, quantity 4, second product, register at checkout, addresses equal the fixture, dummy payment, invoice download, account deleted, even on failure.
- **Show:** [traceability.csv](traceability.csv) row AE-12 or AE-15; `tests/ui/checkout.spec.ts`.

## 4. CI on a public, rate-limited site (1:00)
- **Say:** the site blocks bursts of automated traffic (verification page, HTTP 503 "queue full", HTTP 403). We do **not** bypass it. Instead: 1 worker, smoke gate first, spaced batches. Job status = test result only; RCA and AI can never hide or cause a failure. Schedule 05:00 PKT; 2 scheduled runs passed (GitHub started them hours late; documented).
- **Show:** an Actions run summary with the RCA and quality summary; [assumptions-log.md](assumptions-log.md) row 12.

## 5. RCA agent (2:00)
- **Say:** stages Detect → Collect → Correlate → Hypothesize → Recommend → Publish. Deterministic rules rank competing hypotheses with evidence for and against; confidence is lowered for missing traces and close competitors; `PRODUCT_DEFECT` is capped at 0.45; every record needs human approval.
- **AI second opinion:** sanitised, clipped evidence; schema-checked answer; agree +0.05, disagree −0.10 and flag; can never create `PRODUCT_DEFECT` on an injected fault; max 20 calls per run; any error falls back to the rules.
- **Real numbers:** first AI run (FI-03 × 3): 3 / 3 agreed, median 5.9 s, about $0.012 per call. A run with an invalid key fell back to the rules with the same verdict.
- **Show:** [rca-evidence/fi-03-ai-run/rca-summary.md](rca-evidence/fi-03-ai-run/rca-summary.md) and the prompt/reply files next to it.

## 6. Fault-injection results (1:30)

| Exercise | Injected | RCA | Human decision |
|---|---|---|---|
| FI-01 script fault | Wrong expected cart total on a branch | `TEST_SCRIPT_DEFECT` 0.75, changed spec cited | Accepted; minimal fix `b0c4675`; after-run passed |
| FI-02 network fault | Add-to-cart request aborted in the test | `ENVIRONMENT_OR_NETWORK` 0.8, `PRODUCT_DEFECT` ruled out | Accepted; control run passed |
| FI-03 timing fault | Add-to-cart response delayed 12 s | `TIMING_OR_FLAKINESS` 0.8, 3 / 3 reproduced | Accepted; 3 s delay passed 3 / 3 (isolation) |

- **Say what went wrong too:** smoke run 2 was a site block that the rules first labelled as locator changes (4 / 7 wrong); the rules were fixed and replayed (7 / 7). FI-03 was right only because of its label; the fix (pending-request evidence) is now in the rules and was confirmed in CI run 52502804586 (correct without the label, locator 0).
- **Show:** [fault-injection.md](fault-injection.md); [prompt-log.md](prompt-log.md) entries #4, #5, #7.

## 7. Security and governance (0:45)
- **Say:** site text and logs are data, never instructions: evidence is fenced, instruction-like text removed, secrets/e-mails/card numbers redacted, URLs stripped of query strings (tests SEC-1..6). The key exists only as a GitHub secret and never reaches PR runs. `main` is protected: PR + passing `qa` check required. The AI proposes; humans merge.
- **Show:** [security-controls.md](security-controls.md).

## 8. Metrics, limitations, next steps (1:00)
- **Metrics:** 46 / 46 executed tests passed in the full run (1 flaky, AE-14, HTTP 503); 3 / 3 known faults classified correctly; triage about 6 minutes; 36 offline RCA/security tests.
- **Limitations:** public site blocks local runs, so evidence is CI-only; Chromium only; the AI was measured on one fault type (3 calls); rules are heuristics.
- **Next steps:** AI agreement on real, unlabelled failures (all three injected faults done: 6 / 6 agree); per-category accuracy on a labelled set of real failures; keyless CI sign-in instead of a stored API key.
