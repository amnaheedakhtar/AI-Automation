/**
 * Deterministic RCA (Correlate + Hypothesize stages). Pure function: same input,
 * same output. Produces ranked competing hypotheses with evidence for/against.
 * Policy (skills/rca.md): never call something a PRODUCT_DEFECT without
 * validation; below the decision threshold the result is UNKNOWN.
 */
import type { Category, FailureItem, Hypothesis, RunMeta } from './types';

export const DECISION_THRESHOLD = 0.5;
/** Automatic PRODUCT_DEFECT confidence is capped: humans must validate. */
export const PRODUCT_DEFECT_CAP = 0.45;

export interface Signals {
  injectedFault: string | null;
  locatorTimeout: boolean;
  valueMismatch: boolean;
  netError: boolean;
  firstPartyRequestFailures: number;
  thirdPartyRequestFailures: number;
  firstParty5xx: number;
  testTimeout: boolean;
  infraSetup: boolean;
  passedOnRetry: boolean;
  dataConflict: boolean;
  nonJsonApi: boolean;
  /** Reason the site blocked or refused the runner (block page, 403/429/503 on a page or API), else null. */
  siteBlocked: string | null;
  /** Failed requests for images, fonts, styles or media: page noise, not evidence. */
  staticRequestFailures: number;
  /** First-party page/API request still waiting for a response when the test failed (e.g. "GET /add_to_cart/1, 10.2 s"), else null. */
  slowPending: string | null;
  testFileChanged: boolean;
  testCodeChanged: boolean;
  pageObjectChanged: boolean;
  hasTrace: boolean;
  hasScreenshot: boolean;
}

/** Requests that only decorate a page; their failure cannot explain an assertion. */
const STATIC_TYPES = new Set(['image', 'font', 'stylesheet', 'media']);
const STATIC_URL = /\/get_product_picture\/|\.(png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf)(\?|$)/i;
const isStatic = (r: { url: string; resourceType?: string }) =>
  r.resourceType ? STATIC_TYPES.has(r.resourceType) : STATIC_URL.test(r.url);
/** A request waiting this long when an assertion gives up is timing evidence. */
export const SLOW_PENDING_MS = 5_000;

function slowPendingRequest(f: FailureItem): string | null {
  const slow = (f.evidence?.pendingRequests ?? [])
    .filter((r) => r.firstParty && !isStatic(r) && r.ageMs >= SLOW_PENDING_MS)
    .sort((a, b) => b.ageMs - a.ageMs)[0];
  return slow ? `${slow.method} ${slow.url} still waiting for a response after ${(slow.ageMs / 1000).toFixed(1)} s` : null;
}

/** Statuses a site uses to refuse, rate-limit or shed load. */
const BLOCK_STATUS = new Set([403, 429, 503]);

function siteBlockReason(f: FailureItem, text: string): string | null {
  const marker = f.evidence?.blockPage;
  if (marker === 'verification') return 'site served its bot-verification page ("request is being verified")';
  if (marker === 'queue-full') return 'site served its overload page ("under heavy load / queue full")';
  const api = text.match(/non-JSON body \(HTTP (\d{3})\)/i);
  if (api && BLOCK_STATUS.has(Number(api[1]))) return `API answered HTTP ${api[1]} instead of JSON (site refused or shed the request)`;
  const page = (f.evidence?.httpErrors ?? []).find((h) => BLOCK_STATUS.has(h.status) && !isStatic(h));
  if (page) return `site answered HTTP ${page.status} for ${page.method} ${page.url}`;
  return null;
}

export function extractSignals(f: FailureItem, run: RunMeta): Signals {
  const text = `${f.firstError.message}\n${f.firstError.stack}`;
  const all = f.evidence?.requestFailures ?? [];
  const req = all.filter((r) => !isStatic(r));
  const changed = run.changedFiles;
  const fi = f.annotations.find((a) => a.type === 'fault-injection');
  return {
    injectedFault: fi?.description ?? null,
    locatorTimeout:
      /waiting for (locator|getBy|page\.)/i.test(text) && /timeout|timed out/i.test(text) ||
      /resolved to 0 elements|element\(s\) not found|strict mode violation/i.test(text),
    // Value assertions (toBe/toEqual/toHaveText...). Visibility/state checks are locator problems, not value mismatches.
    valueMismatch:
      /Expected[^\n]*:/.test(text) && /Received[^\n]*:/.test(text) &&
      !/Expected: (visible|hidden|attached|detached|enabled|disabled)/i.test(text) &&
      !/Timeout \d+ms exceeded/i.test(text),
    netError: /net::ERR_|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|socket hang up|ECONNREFUSED/i.test(text),
    firstPartyRequestFailures: req.filter((r) => r.firstParty).length,
    thirdPartyRequestFailures: req.filter((r) => !r.firstParty).length,
    firstParty5xx: (f.evidence?.httpErrors ?? []).filter((h) => h.status >= 500 && !isStatic(h)).length,
    testTimeout: /Test timeout of \d+ms exceeded/i.test(text),
    infraSetup: /Executable doesn't exist|browserType\.launch|Failed to launch|playwright install|ENOSPC|out of memory/i.test(text),
    passedOnRetry: f.passedOnRetry,
    dataConflict: /already exist|fixture: create account/i.test(text),
    nonJsonApi: /non-JSON body/i.test(text),
    siteBlocked: siteBlockReason(f, text),
    staticRequestFailures: all.length - req.length,
    slowPending: slowPendingRequest(f),
    testFileChanged: changed.includes(f.file),
    testCodeChanged: changed.some((c) => /^(tests|src)\//.test(c)),
    pageObjectChanged: changed.some((c) => /^src\/pages\//.test(c)),
    hasTrace: !!f.artifacts.trace,
    hasScreenshot: !!f.artifacts.screenshot,
  };
}

type Draft = Record<Category, { score: number; for: string[]; against: string[] }>;

export function classify(f: FailureItem, run: RunMeta): { signals: Signals; hypotheses: Hypothesis[] } {
  const s = extractSignals(f, run);
  const d = {} as Draft;
  const add = (c: Category, score: number, why: string) => {
    d[c] ??= { score: 0, for: [], against: [] };
    d[c].score = Math.max(d[c].score, score);
    d[c].for.push(why);
  };
  const against = (c: Category, why: string) => {
    d[c] ??= { score: 0, for: [], against: [] };
    d[c].against.push(why);
  };

  // --- Network / environment ---
  if (s.firstPartyRequestFailures > 0) add('ENVIRONMENT_OR_NETWORK', 0.8, `${s.firstPartyRequestFailures} first-party request failure(s) in rca-evidence`);
  if (s.netError) add('ENVIRONMENT_OR_NETWORK', 0.75, 'network error code in error/stack (net::ERR_*/ECONN*)');
  if (s.firstParty5xx > 0) add('ENVIRONMENT_OR_NETWORK', 0.65, `${s.firstParty5xx} first-party HTTP 5xx response(s)`);
  if (s.infraSetup) add('ENVIRONMENT_OR_NETWORK', 0.8, 'runner/browser setup failure before the test logic ran');
  if (s.nonJsonApi) add('ENVIRONMENT_OR_NETWORK', 0.55, 'API returned non-JSON body (outage page or wrapper change)');
  if (s.siteBlocked) add('ENVIRONMENT_OR_NETWORK', 0.9, s.siteBlocked);

  // --- Script defect: code changed + assertion on values ---
  if (s.valueMismatch && s.testFileChanged) add('TEST_SCRIPT_DEFECT', 0.85, `value assertion failed and failing spec ${f.file} changed since ${run.baseRef}`);
  else if (s.valueMismatch && s.testCodeChanged) add('TEST_SCRIPT_DEFECT', 0.6, 'value assertion failed and test/src code changed in this diff');
  if (s.locatorTimeout && (s.testFileChanged || s.pageObjectChanged) && s.firstPartyRequestFailures === 0 && !s.netError && !s.siteBlocked) {
    add('TEST_SCRIPT_DEFECT', 0.7, `locator timeout and ${s.testFileChanged ? `failing spec ${f.file}` : 'page objects'} changed in this diff`);
    add('LOCATOR_OR_UI_CHANGE', 0.4, 'element not found — could also be a site change coinciding with the commit');
  }

  // --- Locator / UI change ---
  if (s.locatorTimeout && !s.testCodeChanged && s.firstPartyRequestFailures === 0 && !s.siteBlocked && !s.slowPending) {
    add('LOCATOR_OR_UI_CHANGE', 0.6, 'element not found / locator timeout with no code change and no request failures');
  }

  // --- Timing / flakiness ---
  if (s.passedOnRetry) add('TIMING_OR_FLAKINESS', 0.75, `failed then passed on retry (${f.attempts} attempts)`);
  if (s.testTimeout && !s.locatorTimeout && !s.valueMismatch) add('TIMING_OR_FLAKINESS', 0.45, 'overall test timeout without a specific assertion');
  if (s.injectedFault === 'FI-03') add('TIMING_OR_FLAKINESS', 0.8, 'test-controlled response delay (FI-03 annotation)');
  if (s.slowPending && (s.locatorTimeout || s.testTimeout)) {
    add('TIMING_OR_FLAKINESS', 0.75, `waited element never appeared while a first-party request was pending: ${s.slowPending}`);
  }

  // --- Data / state ---
  if (s.dataConflict) add('TEST_DATA_OR_STATE', 0.7, 'data conflict message (account exists / fixture setup failed)');

  // --- Third party ---
  if (s.thirdPartyRequestFailures > 0 && s.firstPartyRequestFailures === 0) {
    add('THIRD_PARTY_DEPENDENCY', 0.4, `${s.thirdPartyRequestFailures} third-party request failure(s)`);
  }

  // --- Product defect: only a capped, low-confidence hypothesis ---
  if (s.valueMismatch && !s.testCodeChanged && s.firstPartyRequestFailures === 0 && !s.netError && !s.siteBlocked) {
    add('PRODUCT_DEFECT', PRODUCT_DEFECT_CAP, 'value assertion failed with no code change and no network evidence — needs isolated re-run and manual check');
  }

  // --- Evidence against (rule-outs) ---
  if (s.firstPartyRequestFailures > 0 || s.netError) {
    against('PRODUCT_DEFECT', 'network failures present: symptom may be downstream of transport failure');
    against('LOCATOR_OR_UI_CHANGE', 'element missing is explained by failed request');
  }
  if (s.slowPending) {
    against('LOCATOR_OR_UI_CHANGE', `the page was still waiting for a response (${s.slowPending}): the element may not have appeared yet`);
    against('PRODUCT_DEFECT', 'a slow response is not proof of wrong behaviour; re-run and compare timings first');
  }
  if (s.siteBlocked) {
    against('LOCATOR_OR_UI_CHANGE', 'the site did not serve the real page, so no element could be found');
    against('PRODUCT_DEFECT', 'the site refused or shed the request: the feature under test never ran');
  }
  if (s.staticRequestFailures > 0) {
    against('ENVIRONMENT_OR_NETWORK', `${s.staticRequestFailures} failed image/font/style request(s) ignored: page noise that cannot explain the assertion`);
  }
  if (!s.testCodeChanged) against('TEST_SCRIPT_DEFECT', 'no test/src file changed in this diff');
  if (s.testCodeChanged) against('PRODUCT_DEFECT', 'test code changed in this diff; script change is the simpler explanation');
  if (s.passedOnRetry && d.TEST_SCRIPT_DEFECT) {
    d.TEST_SCRIPT_DEFECT.score = Math.min(d.TEST_SCRIPT_DEFECT.score, 0.45);
    against('TEST_SCRIPT_DEFECT', 'passed on retry: a script defect would fail deterministically');
  }
  if (s.passedOnRetry && d.PRODUCT_DEFECT) {
    d.PRODUCT_DEFECT.score = Math.min(d.PRODUCT_DEFECT.score, 0.2);
    against('PRODUCT_DEFECT', 'same test passed on retry with no code change: intermittent, not a deterministic product failure');
  }
  if (!s.passedOnRetry && f.attempts > 1) against('TIMING_OR_FLAKINESS', `failed consistently across ${f.attempts} attempts`);
  if (s.firstPartyRequestFailures === 0 && !s.netError && !s.infraSetup && !s.siteBlocked && s.firstParty5xx === 0) {
    against('ENVIRONMENT_OR_NETWORK', 'no request failures or network errors captured');
  }

  if (s.injectedFault) {
    // Injected behaviour can never be reported as a real product defect.
    d.PRODUCT_DEFECT = { score: 0, for: [], against: [`test-controlled fault injection (${s.injectedFault}) — not a product defect`] };
  }

  const hypotheses: Hypothesis[] = (Object.entries(d) as Array<[Category, Draft[Category]]>)
    .map(([category, v]) => ({ category, score: round(v.score), evidence_for: v.for, evidence_against: v.against }))
    .filter((h) => h.score > 0 || h.evidence_against.length > 0)
    .sort((a, b) => b.score - a.score);

  return { signals: s, hypotheses };
}

/** Confidence is calibrated down for missing artifacts and close competitors. */
export function decide(hypotheses: Hypothesis[], s: Signals): { classification: Category; confidence: number; flags: string[] } {
  const flags: string[] = [];
  const ranked = hypotheses.filter((h) => h.score > 0);
  const top = ranked[0];
  if (!top || top.score < DECISION_THRESHOLD) {
    flags.push('BELOW_DECISION_THRESHOLD');
    return { classification: 'UNKNOWN', confidence: round(top?.score ?? 0.1), flags };
  }
  let conf = top.score;
  if (!s.hasTrace) {
    conf -= 0.15;
    flags.push('TRACE_MISSING');
  }
  if (!s.hasScreenshot && !s.hasTrace) flags.push('NO_VISUAL_EVIDENCE');
  const second = ranked[1];
  if (second && top.score - second.score < 0.15) {
    conf -= 0.1;
    flags.push('CLOSE_COMPETING_HYPOTHESIS');
  }
  conf = Math.min(0.95, Math.max(0.05, conf));
  return { classification: conf < DECISION_THRESHOLD ? 'UNKNOWN' : top.category, confidence: round(conf), flags };
}

const round = (n: number) => Math.round(n * 100) / 100;
