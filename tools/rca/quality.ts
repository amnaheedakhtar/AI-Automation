/**
 * Quality reporting step (agent 6 in agents/orchestrator.md).
 * Reads the run's results, the RCA report and the AI audit log, and writes
 * reports/quality-summary.md + .json (also to the GitHub job summary).
 * It only reports and suggests: the release go/no-go decision stays with a human.
 * Missing inputs are reported as missing, never guessed.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** List prices in USD per million tokens (input, output). Unknown models get no cost estimate. */
const PRICES: Record<string, [number, number]> = {
  'claude-sonnet-5-5': [2, 10],
};

export interface QualityInput {
  stats?: { expected: number; unexpected: number; flaky: number; skipped: number; duration: number } | null;
  rca?: {
    mode?: string;
    records: Array<{ classification: string; confidence: number; injected_fault?: string | null; ai?: { agreement?: string } }>;
  } | null;
  audit?: Array<Record<string, unknown>>;
}

export interface QualityMetrics {
  executed: number;
  passedFirstTime: number;
  flaky: number;
  failed: number;
  skipped: number;
  passRate: number | null;
  flakyRate: number | null;
  durationS: number | null;
  rcaByClass: Record<string, number>;
  injectedFailures: number;
  realFailures: number;
  ai: { calls: number; ok: number; agrees: number; disagrees: number; medianLatencyMs: number | null; costUsd: number | null };
  releaseHint: string;
}

const pct = (n: number | null) => (n === null ? 'n/a' : `${(n * 100).toFixed(1)}%`);

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export function qualityMetrics(input: QualityInput): QualityMetrics {
  const st = input.stats ?? null;
  const executed = st ? st.expected + st.unexpected + st.flaky : 0;
  const records = input.rca?.records ?? [];
  const rcaByClass: Record<string, number> = {};
  for (const r of records) rcaByClass[r.classification] = (rcaByClass[r.classification] ?? 0) + 1;
  const injectedFailures = records.filter((r) => r.injected_fault).length;
  const realFailures = records.length - injectedFailures;

  const calls = (input.audit ?? []).filter((a) => a.step === 'ai-opinion');
  const ok = calls.filter((a) => a.outcome === 'ok');
  let costUsd: number | null = null;
  if (ok.length && ok.every((a) => PRICES[String(a.model)] && typeof a.inputTokens === 'number' && typeof a.outputTokens === 'number')) {
    costUsd = ok.reduce((sum, a) => {
      const [pin, pout] = PRICES[String(a.model)];
      return sum + ((a.inputTokens as number) * pin + (a.outputTokens as number) * pout) / 1e6;
    }, 0);
  }

  let releaseHint: string;
  if (!st) releaseHint = 'NO DATA: no test report found; nothing can be concluded';
  else if (st.unexpected === 0 && records.length === 0) releaseHint = st.flaky ? `GO (pending reviewer): all tests passed, ${st.flaky} only after retry: check the flaky RCA` : 'GO (pending reviewer): all executed tests passed';
  else if (realFailures === 0) releaseHint = 'EXPECTED FAILURES ONLY: every failure is a labelled fault injection';
  else releaseHint = `HOLD: ${realFailures} failure(s) need human review of the RCA before any release decision`;

  return {
    executed,
    passedFirstTime: st?.expected ?? 0,
    flaky: st?.flaky ?? 0,
    failed: st?.unexpected ?? 0,
    skipped: st?.skipped ?? 0,
    passRate: executed ? (st!.expected + st!.flaky) / executed : null,
    flakyRate: executed ? st!.flaky / executed : null,
    durationS: st ? Math.round(st.duration / 1000) : null,
    rcaByClass,
    injectedFailures,
    realFailures,
    ai: {
      calls: calls.length,
      ok: ok.length,
      agrees: records.filter((r) => r.ai?.agreement === 'agrees').length,
      disagrees: records.filter((r) => r.ai?.agreement === 'disagrees').length,
      medianLatencyMs: median(calls.map((a) => Number(a.latencyMs)).filter((n) => Number.isFinite(n))),
      costUsd: costUsd === null ? null : Math.round(costUsd * 10000) / 10000,
    },
    releaseHint,
  };
}

export function qualityMarkdown(m: QualityMetrics, rcaMode?: string): string {
  const classes = Object.entries(m.rcaByClass).map(([c, n]) => `${c} × ${n}`).join(', ') || 'none';
  const ai = m.ai.calls
    ? `${m.ai.ok}/${m.ai.calls} calls ok; agrees ${m.ai.agrees}, disagrees ${m.ai.disagrees}; median ${m.ai.medianLatencyMs ?? 'n/a'} ms; cost ${m.ai.costUsd === null ? 'n/a' : `$${m.ai.costUsd.toFixed(4)}`}`
    : 'no model calls';
  return [
    '# Quality summary',
    '',
    '| Metric | Value |',
    '|---|---|',
    `| Executed tests | ${m.executed} (skipped ${m.skipped}) |`,
    `| Pass rate (after retries) | ${pct(m.passRate)} |`,
    `| Passed first time / flaky / failed | ${m.passedFirstTime} / ${m.flaky} / ${m.failed} |`,
    `| Flaky rate | ${pct(m.flakyRate)} |`,
    `| Duration (test time) | ${m.durationS === null ? 'n/a' : `${m.durationS} s`} |`,
    `| RCA records | ${classes} (${m.injectedFailures} injected, ${m.realFailures} real) |`,
    `| RCA mode | ${rcaMode ?? 'n/a'} |`,
    `| AI second opinion | ${ai} |`,
    `| Release hint | **${m.releaseHint}** |`,
    '',
    '_The release go/no-go decision is made by a human reviewer; this summary only reports._',
    '',
  ].join('\n');
}

function readJson<T>(p: string): T | null {
  try {
    return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : null;
  } catch {
    return null;
  }
}

function main(): void {
  const results = readJson<{ stats?: QualityInput['stats'] }>('reports/playwright-results.json');
  const rca = readJson<NonNullable<QualityInput['rca']>>('reports/rca/rca-report.json');
  const auditPath = 'reports/rca/audit.jsonl';
  const audit = existsSync(auditPath)
    ? readFileSync(auditPath, 'utf8').split('\n').filter(Boolean).flatMap((l) => {
        try {
          return [JSON.parse(l) as Record<string, unknown>];
        } catch {
          return [];
        }
      })
    : [];
  const m = qualityMetrics({ stats: results?.stats ?? null, rca, audit });
  const md = qualityMarkdown(m, rca?.mode);
  mkdirSync('reports', { recursive: true });
  writeFileSync(path.join('reports', 'quality-summary.md'), md);
  writeFileSync(path.join('reports', 'quality-summary.json'), JSON.stringify(m, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
  console.log(`[report:quality] ${m.releaseHint} -> reports/quality-summary.md`);
}

if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error(`[report:quality] unexpected error (test result unaffected): ${(e as Error).message}`);
  }
}
