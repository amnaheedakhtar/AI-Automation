/**
 * Offline unit tests for the deterministic RCA rules. No browser, no network.
 * Run: npx playwright test --project=rca-unit
 */
import { test, expect } from '@playwright/test';
import { classify, decide } from './classify';
import { recommendedAction } from './analyze';
import type { FailureItem, RunMeta } from './types';

const run = (changedFiles: string[] = []): RunMeta => ({
  generatedAt: '', commitSha: 'x', branch: 'b', event: 'local', runUrl: 'local', baseRef: 'HEAD~1',
  changedFiles, reportFound: true, stats: null,
});

const failure = (over: Partial<FailureItem> = {}): FailureItem => ({
  id: 'id', title: 't', titlePath: ['t'], file: 'tests/ui/cart.spec.ts', line: 1, project: 'ui',
  scenarioIds: ['AE-12'], risk: 'P0', outcome: 'unexpected', attempts: 2, passedOnRetry: false,
  firstError: { message: '', stack: '' }, artifacts: { trace: 'trace.zip', screenshot: 's.png', other: [] },
  evidence: null, annotations: [], ...over,
});

const VALUE = 'Error: AE-12 [P0] total\n\nExpected: 2500\nReceived: 2000';
const LOCATOR = "Error: expect(locator).toBeVisible() failed\nLocator: locator('#cartModal')\nExpected: visible\nTimeout: 10000ms\nError: element(s) not found\nCall log:\n  - waiting for locator('#cartModal')";

function verdict(f: FailureItem, r: RunMeta) {
  const { signals, hypotheses } = classify(f, r);
  return decide(hypotheses, signals);
}

test('FI-01: value mismatch + failing spec changed => TEST_SCRIPT_DEFECT', () => {
  const v = verdict(failure({ firstError: { message: VALUE, stack: '' } }), run(['tests/ui/cart.spec.ts']));
  expect(v.classification).toBe('TEST_SCRIPT_DEFECT');
  expect(v.confidence).toBeGreaterThanOrEqual(0.8);
});

test('FI-01 (locator variant): locator timeout + spec changed => TEST_SCRIPT_DEFECT', () => {
  const v = verdict(failure({ firstError: { message: LOCATOR, stack: '' } }), run(['tests/ui/cart.spec.ts']));
  expect(v.classification).toBe('TEST_SCRIPT_DEFECT');
});

test('FI-02: first-party request aborted => ENVIRONMENT_OR_NETWORK, never PRODUCT_DEFECT', () => {
  const f = failure({
    firstError: { message: LOCATOR, stack: '' },
    annotations: [{ type: 'fault-injection', description: 'FI-02' }],
    evidence: { requestFailures: [{ method: 'GET', url: 'https://automationexercise.com/add_to_cart/1', resourceType: 'xhr', firstParty: true, failure: 'net::ERR_FAILED' }] },
  });
  const { signals, hypotheses } = classify(f, run());
  expect(decide(hypotheses, signals).classification).toBe('ENVIRONMENT_OR_NETWORK');
  expect(hypotheses.find((h) => h.category === 'PRODUCT_DEFECT')?.score ?? 0).toBe(0);
});

test('FI-03: injected delay => TIMING_OR_FLAKINESS', () => {
  const f = failure({ firstError: { message: LOCATOR, stack: '' }, annotations: [{ type: 'fault-injection', description: 'FI-03' }] });
  expect(verdict(f, run()).classification).toBe('TIMING_OR_FLAKINESS');
});

test('locator timeout, no code change, no network failure => LOCATOR_OR_UI_CHANGE', () => {
  expect(verdict(failure({ firstError: { message: LOCATOR, stack: '' } }), run()).classification).toBe('LOCATOR_OR_UI_CHANGE');
});

test('passed on retry => TIMING_OR_FLAKINESS even if spec changed', () => {
  const f = failure({ passedOnRetry: true, outcome: 'flaky', firstError: { message: VALUE, stack: '' } });
  expect(verdict(f, run(['tests/ui/cart.spec.ts'])).classification).toBe('TIMING_OR_FLAKINESS');
});

test('unvalidated value mismatch is UNKNOWN, not a product defect', () => {
  const v = verdict(failure({ firstError: { message: VALUE, stack: '' } }), run());
  expect(v.classification).toBe('UNKNOWN');
  expect(v.flags).toContain('BELOW_DECISION_THRESHOLD');
});

test('missing trace lowers confidence', () => {
  const withTrace = verdict(failure({ firstError: { message: VALUE, stack: '' } }), run(['tests/ui/cart.spec.ts']));
  const noTrace = verdict(failure({ firstError: { message: VALUE, stack: '' }, artifacts: { other: [] } }), run(['tests/ui/cart.spec.ts']));
  expect(noTrace.confidence).toBeLessThan(withTrace.confidence);
  expect(noTrace.flags).toContain('TRACE_MISSING');
});

test('browser setup failure => ENVIRONMENT_OR_NETWORK', () => {
  const f = failure({ firstError: { message: "browserType.launch: Executable doesn't exist at /ms-playwright/chromium", stack: '' } });
  expect(verdict(f, run()).classification).toBe('ENVIRONMENT_OR_NETWORK');
});

// --- Site blocks and page noise (added 2026-12-24 from real CI failures) ---
const PAGE_403 = { httpErrors: [{ status: 403, url: 'https://automationexercise.com/products', method: 'GET', resourceType: 'document' }] };

test('site answers 403 on the page => ENVIRONMENT_OR_NETWORK, not LOCATOR_OR_UI_CHANGE (smoke run 51615726528)', () => {
  const { signals, hypotheses } = classify(failure({ firstError: { message: LOCATOR, stack: '' }, evidence: PAGE_403 }), run());
  const v = decide(hypotheses, signals);
  expect(v.classification).toBe('ENVIRONMENT_OR_NETWORK');
  expect(v.confidence).toBeGreaterThanOrEqual(0.85);
  expect(hypotheses.find((h) => h.category === 'LOCATOR_OR_UI_CHANGE')?.score ?? 0).toBe(0);
  expect(recommendedAction(v.classification, signals)).toContain('site blocked or refused');
});

test('API answers 403 instead of JSON => ENVIRONMENT_OR_NETWORK with high confidence', () => {
  const msg = 'Error: API https://automationexercise.com/api/productsList returned non-JSON body (HTTP 403): ';
  const v = verdict(failure({ project: 'api', firstError: { message: msg, stack: '' } }), run());
  expect(v.classification).toBe('ENVIRONMENT_OR_NETWORK');
  expect(v.confidence).toBeGreaterThanOrEqual(0.85);
});

test('bot-verification page marker => ENVIRONMENT_OR_NETWORK, not LOCATOR_OR_UI_CHANGE', () => {
  const v = verdict(failure({ firstError: { message: LOCATOR, stack: '' }, evidence: { blockPage: 'verification' } }), run());
  expect(v.classification).toBe('ENVIRONMENT_OR_NETWORK');
});

test('503 "queue full" on the page beats "passed on retry" (AE-06, run 51375425045)', () => {
  const f = failure({
    passedOnRetry: true, outcome: 'flaky', firstError: { message: LOCATOR, stack: '' },
    evidence: { blockPage: 'queue-full', httpErrors: [{ status: 503, url: 'https://automationexercise.com/products', method: 'GET' }] },
  });
  expect(verdict(f, run()).classification).toBe('ENVIRONMENT_OR_NETWORK');
});

test('aborted product image is ignored: no false ENVIRONMENT_OR_NETWORK competitor (FI-01, run 51605880321)', () => {
  const f = failure({
    firstError: { message: VALUE, stack: '' },
    evidence: { requestFailures: [{ method: 'GET', url: 'https://automationexercise.com/get_product_picture/1', resourceType: 'image', firstParty: true, failure: 'net::ERR_ABORTED' }] },
  });
  const v = verdict(f, run(['tests/ui/cart.spec.ts']));
  expect(v.classification).toBe('TEST_SCRIPT_DEFECT');
  expect(v.confidence).toBe(0.85);
  expect(v.flags).not.toContain('CLOSE_COMPETING_HYPOTHESIS');
});

test('503 on images only is noise; 503 on the page is a site problem', () => {
  const images = { httpErrors: [{ status: 503, url: 'https://automationexercise.com/get_product_picture/5', method: 'GET' }] };
  expect(verdict(failure({ firstError: { message: LOCATOR, stack: '' }, evidence: images }), run()).classification).toBe('LOCATOR_OR_UI_CHANGE');
  const pageDown = { httpErrors: [{ status: 503, url: 'https://automationexercise.com/view_cart', method: 'GET' }] };
  expect(verdict(failure({ firstError: { message: LOCATOR, stack: '' }, evidence: pageDown }), run()).classification).toBe('ENVIRONMENT_OR_NETWORK');
});

test('injected fault gets "expected failure, no fix needed" as its action', () => {
  const f = failure({
    firstError: { message: LOCATOR, stack: '' },
    annotations: [{ type: 'fault-injection', description: 'FI-02' }],
    evidence: { requestFailures: [{ method: 'GET', url: 'https://automationexercise.com/add_to_cart/1', resourceType: 'xhr', firstParty: true, failure: 'net::ERR_FAILED' }] },
  });
  const { signals, hypotheses } = classify(f, run());
  const action = recommendedAction(decide(hypotheses, signals).classification, signals);
  expect(action).toContain('Expected failure');
  expect(action).not.toContain('re-run when');
});

// --- Slow pending request (recorded from 2026-12-29): timing without relying on the FI-03 label ---
const pending = (ageMs: number, url = 'https://automationexercise.com/add_to_cart/1', resourceType = 'xhr') => ({
  requestFailures: [], httpErrors: [],
  pendingRequests: [{ method: 'GET', url, resourceType, firstParty: true, ageMs }],
});

test('unlabelled slow response: element waited for + first-party request pending 10 s => TIMING_OR_FLAKINESS, not LOCATOR_OR_UI_CHANGE', () => {
  const f = failure({ firstError: { message: LOCATOR, stack: '' }, evidence: pending(10_200) });
  const { hypotheses } = classify(f, run());
  const v = verdict(f, run());
  expect(v.classification).toBe('TIMING_OR_FLAKINESS');
  expect(v.confidence).toBe(0.75);
  const loc = hypotheses.find((h) => h.category === 'LOCATOR_OR_UI_CHANGE');
  expect(loc?.score ?? 0).toBe(0);
  expect(loc?.evidence_against.join(' ')).toContain('still waiting for a response');
});

test('short or static pending requests are not timing evidence: locator timeout stays LOCATOR_OR_UI_CHANGE', () => {
  const short = failure({ firstError: { message: LOCATOR, stack: '' }, evidence: pending(800) });
  expect(verdict(short, run()).classification).toBe('LOCATOR_OR_UI_CHANGE');
  const image = failure({ firstError: { message: LOCATOR, stack: '' }, evidence: pending(10_000, 'https://automationexercise.com/get_product_picture/1', 'image') });
  expect(verdict(image, run()).classification).toBe('LOCATOR_OR_UI_CHANGE');
});

test('FI-03 with pending evidence: TIMING_OR_FLAKINESS 0.8 and the locator runner-up is gone', () => {
  const f = failure({
    firstError: { message: LOCATOR, stack: '' }, evidence: pending(10_100),
    annotations: [{ type: 'fault-injection', description: 'FI-03' }],
  });
  const { hypotheses } = classify(f, run());
  expect(verdict(f, run())).toMatchObject({ classification: 'TIMING_OR_FLAKINESS', confidence: 0.8 });
  expect(hypotheses.filter((h) => h.score > 0).map((h) => h.category)).toEqual(['TIMING_OR_FLAKINESS']);
});
