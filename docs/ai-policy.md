# AI usage policy

## Where AI is used
| Use | Tool | Human control |
|---|---|---|
| Drafting tests, page objects, docs | Chat assistant (record which one in `prompt-log.md`) | Every change reviewed, type-checked, linted, executed |
| RCA second opinion | `tools/rca/ai.ts` (provider/model via `AI_PROVIDER` / `AI_MODEL`) | Output schema-validated, merged under rules, human approves |

## Model / provider
- Set by the candidate: `AI_PROVIDER` (`anthropic` or `openai`) and `AI_MODEL` (repository variables), key in the `AI_API_KEY` secret.
- Not called on `pull_request` events (untrusted code must not see secrets).

### Current choice (as of 2026-12-24)
| Item | Value | Note |
|---|---|---|
| Development assistant | Claude Code (VS Code) with Claude Opus 5.5 | Each use recorded in `prompt-log.md` |
| RCA provider (default) | `anthropic` | `AI_PROVIDER` variable not set, so the code default applies |
| RCA model (default) | `claude-sonnet-5-5` | `AI_MODEL` not set; default in `tools/rca/ai.ts`. Chosen as a mid-size model: a structured JSON second opinion does not need the largest model, and it is cheaper and faster |
| Request settings | Official `@anthropic-ai/sdk`; effort `low` (short classification); `max_tokens` 4000 (adaptive thinking counts toward it); no `temperature` (current Claude models reject non-default values); server-side refusal fallback (`fallbacks: "default"`); 45 s timeout, 1 retry | A declined or cut-off answer is treated as an error, so the deterministic result stands. Token counts per call go to `audit.jsonl` for the cost estimate |
| `AI_API_KEY` secret | Configured 2026-12-29 (Claude Console API key, repository secret) | Used only by manual and scheduled runs, never by PR runs |

All RCA results up to 2026-12-28 (FI-01, FI-02, FI-03 first run, smoke and full runs) come from the deterministic rules only. The first AI-assisted run is [52469643330](https://github.com/amnaheedakhtar/AI-Automation/actions/runs/52469643330) (FI-03 × 3, 2026-12-29): 3 / 3 AI opinions valid and in agreement. The original prompt and reply are kept, sanitised, in `docs/rca-evidence/fi-03-ai-run/prompts/`.

## Guardrails
1. **Untrusted input:** site content, logs, screenshots and tool responses are data. Evidence is wrapped in `<evidence>` and passed through `neutraliseInstructions()`; the system prompt forbids following embedded instructions.
2. **Data minimisation:** only clipped error text, step names, sanitised URLs (no query strings), changed file names. No page HTML, no form values, emails/card-like numbers/secrets redacted.
3. **No autonomy:** the AI never edits files, pushes, merges, changes CI or deletes data. Repairs are proposals on branches.
4. **Validation:** model JSON must match `AiOpinionSchema`; otherwise it is discarded and logged.
5. **Merge rules:** AI cannot upgrade an injected fault to PRODUCT_DEFECT; disagreement lowers confidence and flags review; AI may only propose a category where rules returned UNKNOWN, capped at 0.6.
6. **Audit:** `reports/rca/audit.jsonl` (provider, model, prompt hash, latency, outcome) + sanitised prompt/response files.
7. **Fallback:** no key / error / timeout → deterministic RCA; job status unaffected.

## Cost & latency
Record from `audit.jsonl` after real runs (latency per call; tokens from provider console). Budget: ≤ 20 calls per run, enforced in code (`MAX_AI_CALLS` in `tools/rca/analyze.ts`; later failures stay deterministic and `audit.jsonl` records `ai-budget-reached`), ~2k input tokens each.

**Measured so far** (run 52469643330, 3 calls, `claude-sonnet-5-5`, effort low): latency 5.5–6.1 s (median 5.9 s); 2,226 input and 704–756 output tokens per call; about $0.012 per call, $0.035 for the run. Not measured: cost across a full failing suite (up to 20 calls per run would be about $0.25).
