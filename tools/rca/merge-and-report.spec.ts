/**
 * Offline tests for the AI merge rules, prompt-file naming and the quality summary.
 * The model replies below are SIMULATED inputs written for these tests; they are not real AI output.
 * Run: npx playwright test --project=rca-unit
 */
import { test, expect } from '@playwright/test';
import { aiCallPlan, MAX_AI_CALLS, mergeAiOpinion } from './analyze';
import { promptFileBase } from './ai';
import { qualityMetrics, qualityMarkdown } from './quality';

test('MERGE-1 AI agrees: confidence +0.05, no flags', () => {
  const m = mergeAiOpinion({ classification: 'TIMING_OR_FLAKINESS', confidence: 0.8 }, { classification: 'TIMING_OR_FLAKINESS', confidence: 0.72 }, 'FI-03');
  expect(m).toEqual({ classification: 'TIMING_OR_FLAKINESS', confidence: 0.85, agreement: 'agrees', flags: [] });
});

test('MERGE-2 AI disagrees: rules keep the category, confidence -0.10, flagged for review', () => {
  const m = mergeAiOpinion({ classification: 'TEST_SCRIPT_DEFECT', confidence: 0.75 }, { classification: 'LOCATOR_OR_UI_CHANGE', confidence: 0.9 }, null);
  expect(m).toEqual({ classification: 'TEST_SCRIPT_DEFECT', confidence: 0.65, agreement: 'disagrees', flags: ['AI_DISAGREES_REVIEW_REQUIRED'] });
});

test('MERGE-3 disagreement that drops below the 0.5 threshold turns the verdict into UNKNOWN', () => {
  const m = mergeAiOpinion({ classification: 'LOCATOR_OR_UI_CHANGE', confidence: 0.55 }, { classification: 'TIMING_OR_FLAKINESS', confidence: 0.7 }, null);
  expect(m.classification).toBe('UNKNOWN');
  expect(m.confidence).toBe(0.45);
  expect(m.flags).toEqual(['AI_DISAGREES_REVIEW_REQUIRED', 'BELOW_DECISION_THRESHOLD_AFTER_MERGE']);
});

test('MERGE-4 AI cannot turn an injected fault into PRODUCT_DEFECT', () => {
  const m = mergeAiOpinion({ classification: 'ENVIRONMENT_OR_NETWORK', confidence: 0.8 }, { classification: 'PRODUCT_DEFECT', confidence: 0.95 }, 'FI-02');
  expect(m.classification).toBe('ENVIRONMENT_OR_NETWORK');
  expect(m.confidence).toBe(0.7);
  expect(m.flags).toContain('AI_PRODUCT_DEFECT_ON_INJECTED_FAULT_REJECTED');
});

test('MERGE-5 where rules say UNKNOWN, the AI may propose a category: capped at 0.6 and flagged', () => {
  const m = mergeAiOpinion({ classification: 'UNKNOWN', confidence: 0.3 }, { classification: 'ENVIRONMENT_OR_NETWORK', confidence: 0.85 }, null);
  expect(m).toEqual({ classification: 'ENVIRONMENT_OR_NETWORK', confidence: 0.6, agreement: 'disagrees', flags: ['AI_PROPOSED_CATEGORY_REVIEW_REQUIRED'] });
});

test('MERGE-6 the AI can never propose PRODUCT_DEFECT, and a low-confidence proposal is ignored', () => {
  const pd = mergeAiOpinion({ classification: 'UNKNOWN', confidence: 0.3 }, { classification: 'PRODUCT_DEFECT', confidence: 0.9 }, null);
  expect(pd.classification).toBe('UNKNOWN');
  const weak = mergeAiOpinion({ classification: 'UNKNOWN', confidence: 0.3 }, { classification: 'ENVIRONMENT_OR_NETWORK', confidence: 0.5 }, null);
  expect(weak.classification).toBe('UNKNOWN');
  expect(weak.flags).toEqual(['AI_DISAGREES_REVIEW_REQUIRED']);
});

test('AUDIT-1 repeats of one test keep separate prompt/reply files', () => {
  const id = 'tests/x.spec.ts:24:fault-injection';
  expect([promptFileBase(id), promptFileBase(id), promptFileBase(id)]).toEqual([
    'tests_x.spec.ts_24_fault-injection', 'tests_x.spec.ts_24_fault-injection.2', 'tests_x.spec.ts_24_fault-injection.3',
  ]);
  expect(promptFileBase('tests/y.spec.ts:1:ui')).toBe('tests_y.spec.ts_1_ui');
});

test('QUALITY-1 green run with one flaky test: pass and flaky rate, GO pending reviewer', () => {
  const m = qualityMetrics({ stats: { expected: 45, unexpected: 0, flaky: 1, skipped: 2, duration: 463_000 }, rca: { records: [] } });
  expect(m.executed).toBe(46);
  expect(m.passRate).toBe(1);
  expect(m.flakyRate).toBeCloseTo(1 / 46, 5);
  expect(m.releaseHint).toMatch(/^GO \(pending reviewer\)/);
  expect(qualityMarkdown(m)).toContain('human reviewer');
});

test('QUALITY-2 injected failures only, with AI cost and latency from audit.jsonl (FI-03 AI run 52469643330 values)', () => {
  const rec = { classification: 'TIMING_OR_FLAKINESS', confidence: 0.85, injected_fault: 'FI-03', ai: { agreement: 'agrees' } };
  const call = (latencyMs: number, outputTokens: number) => ({ step: 'ai-opinion', outcome: 'ok', model: 'claude-sonnet-5-5', latencyMs, inputTokens: 2226, outputTokens });
  const m = qualityMetrics({
    stats: { expected: 0, unexpected: 3, flaky: 0, skipped: 0, duration: 42_000 },
    rca: { records: [rec, rec, rec] },
    audit: [call(5903, 714), call(5457, 704), call(6065, 756)],
  });
  expect(m.releaseHint).toMatch(/^EXPECTED FAILURES ONLY/);
  expect(m.ai).toEqual({ calls: 3, ok: 3, agrees: 3, disagrees: 0, medianLatencyMs: 5903, costUsd: 0.0351 });
});

test('QUALITY-3 a real failure means HOLD; no report means NO DATA', () => {
  const real = qualityMetrics({ stats: { expected: 40, unexpected: 1, flaky: 0, skipped: 0, duration: 1 }, rca: { records: [{ classification: 'UNKNOWN', confidence: 0.3 }] } });
  expect(real.releaseHint).toMatch(/^HOLD: 1 failure/);
  expect(qualityMetrics({}).releaseHint).toMatch(/^NO DATA/);
});

test('BUDGET-1 at most 20 model calls per run; later failures stay deterministic; none when AI is off', () => {
  const plan = aiCallPlan(25, true);
  expect(MAX_AI_CALLS).toBe(20);
  expect(plan.filter(Boolean)).toHaveLength(20);
  expect(plan.slice(20)).toEqual([false, false, false, false, false]);
  expect(aiCallPlan(3, false)).toEqual([false, false, false]);
});
