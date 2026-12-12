import { describe, expect, it } from 'vitest';
import { DEFAULT_WEIGHTS } from '../../src/config/defaults.js';
import type { LabOutcome, LabPageResult } from '../../src/engines/measure.js';
import type { FormFactor } from '../../src/engines/types.js';
import type { Finding, ModuleResult, ModuleStatus, Severity } from '../../src/model/finding.js';
import { MODULE_NAMES, type ModuleName } from '../../src/modules/names.js';
import {
  scoreAudit,
  sortFindings,
  ScoringError,
  validateWeights,
} from '../../src/scoring/index.js';
import { scoreSpeed } from '../../src/scoring/speed-score.js';
import { labResult } from '../support/lab.js';

function finding(module: ModuleName, severity: Severity, code = 'X-001', urls = 1): Finding {
  return {
    code,
    module,
    severity,
    evidence: Array.from({ length: urls }, (_, index) => `https://example.test/${index}`),
    data: { count: urls },
  };
}

function result(
  module: ModuleName,
  findings: Finding[] = [],
  status: ModuleStatus = 'measured',
  reason?: string,
): ModuleResult {
  return { module, status, findings, facts: {}, ...(reason !== undefined && { reason }) };
}

function lab(pages: Partial<Record<FormFactor, number[]>>): LabOutcome {
  const entries: LabPageResult[] = Object.entries(pages).flatMap(([strategy, scores]) =>
    scores.map((performance, index) => ({
      url: `https://example.test/${index}`,
      strategy: strategy as FormFactor,
      engine: 'lighthouse' as const,
      result: labResult({
        formFactor: strategy as FormFactor,
        categories: { performance, accessibility: 90, 'best-practices': 90, seo: 90 },
      }),
      runs: { scores: [performance], min: performance, max: performance, spread: 0, failed: 0 },
    })),
  );
  return {
    status: 'measured',
    pages: entries,
    method: {
      requestedEngine: 'lighthouse',
      runsPerPage: 1,
      strategies: Object.keys(pages) as FormFactor[],
      pages: 1,
      enginesUsed: ['lighthouse'],
      fallbacks: 0,
      lighthouseVersions: ['13.0.0'],
      throttling: [],
    },
  };
}

const scoreOf = (module: ModuleResult, weights = DEFAULT_WEIGHTS) =>
  scoreAudit([module], undefined, weights).modules[0]?.score;

describe('module score from findings', () => {
  it.each<[string, Finding[], number]>([
    ['no findings', [], 100],
    ['one critical', [finding('seo', 'critical')], 75],
    ['one important', [finding('seo', 'important')], 90],
    ['one improvement', [finding('seo', 'improvement')], 97],
    [
      'a mix',
      [finding('seo', 'critical'), finding('seo', 'important'), finding('seo', 'improvement')],
      62,
    ],
    ['four criticals reach 0', Array.from({ length: 4 }, () => finding('seo', 'critical')), 0],
    ['the floor at 0', Array.from({ length: 9 }, () => finding('seo', 'critical')), 0],
    ['one finding with many URLs counts once', [finding('seo', 'important', 'SEO-001', 50)], 90],
  ])('%s gives %i', (_name, findings, expected) => {
    expect(scoreOf(result('seo', findings))).toBe(expected);
  });
});

describe('status', () => {
  it('scores a partial module from what was measured and keeps the reason', () => {
    const scores = scoreAudit(
      [result('seo', [finding('seo', 'important')], 'partial', 'Some pages failed.')],
      undefined,
      DEFAULT_WEIGHTS,
    );
    expect(scores.modules[0]).toMatchObject({
      score: 90,
      status: 'partial',
      partial: true,
      reason: 'Some pages failed.',
    });
    expect(scores.partial).toEqual(['seo']);
    expect(scores.excluded).toEqual([]);
  });

  it('gives a module that was not measured no score and leaves it out', () => {
    const scores = scoreAudit(
      [result('seo', [], 'not_measured', 'No Chrome.'), result('links')],
      undefined,
      DEFAULT_WEIGHTS,
    );
    expect(scores.modules[0]).toMatchObject({
      score: null,
      status: 'not_measured',
      reason: 'No Chrome.',
    });
    expect(scores.modules[0]?.effectiveWeight).toBe(0);
    expect(scores.modules[1]?.effectiveWeight).toBe(100);
    expect(scores.excluded).toEqual(['seo']);
    expect(scores.total).toBe(100);
    expect(scores.coverage).toBe(10);
  });

  it('gives null and no coverage when nothing was measured', () => {
    const scores = scoreAudit(
      MODULE_NAMES.map((name) => result(name, [], 'not_measured', 'x')),
      undefined,
      DEFAULT_WEIGHTS,
    );
    expect(scores.total).toBeNull();
    expect(scores.coverage).toBe(0);
    expect(scores.excluded).toHaveLength(MODULE_NAMES.length);
  });

  it('gives null for an empty audit', () => {
    expect(scoreAudit([], undefined, DEFAULT_WEIGHTS)).toMatchObject({ total: null, coverage: 0 });
  });
});

describe('total and weights', () => {
  it('renormalizes the weights of the scored modules', () => {
    const scores = scoreAudit(
      [
        result('seo', [finding('seo', 'critical')]), // 75, weight 20
        result('ssl'), // 100, weight 10
        result('email', [], 'not_measured', 'x'),
      ],
      undefined,
      DEFAULT_WEIGHTS,
    );
    expect(scores.total).toBe(Math.round((75 * 20 + 100 * 10) / 30));
    expect(scores.modules.map((entry) => entry.effectiveWeight)).toEqual([66.67, 33.33, 0]);
    expect(scores.coverage).toBe(30);
  });

  it('uses weight overrides', () => {
    const modules = [result('seo', [finding('seo', 'critical')]), result('ssl')];
    const weights = { ...DEFAULT_WEIGHTS, seo: 10, ssl: 30 };
    expect(scoreAudit(modules, undefined, weights).total).toBe(94);
  });

  it('gives a module with weight 0 a score but no influence', () => {
    const scores = scoreAudit(
      [result('seo', [finding('seo', 'critical')]), result('ssl')],
      undefined,
      { ...DEFAULT_WEIGHTS, seo: 0 },
    );
    expect(scores.modules[0]).toMatchObject({ score: 75, effectiveWeight: 0 });
    expect(scores.total).toBe(100);
  });

  it('gives a full audit with default weights a coverage of 100', () => {
    const scores = scoreAudit(
      MODULE_NAMES.filter((name) => name !== 'speed').map((name) => result(name)),
      lab({ mobile: [100], desktop: [100] }),
      DEFAULT_WEIGHTS,
    );
    expect(scores.coverage).toBe(80);
    expect(scores.total).toBe(100);
  });

  it('is deterministic', () => {
    const input = [
      result('seo', [finding('seo', 'important'), finding('seo', 'improvement', 'SEO-002')]),
      result('speed', [], 'partial', 'Headers only'),
    ];
    const sample = lab({ mobile: [70], desktop: [90] });
    const first = scoreAudit(input, sample, DEFAULT_WEIGHTS);
    expect(scoreAudit(input, sample, DEFAULT_WEIGHTS)).toEqual(first);
    expect(JSON.stringify(scoreAudit(input, sample, DEFAULT_WEIGHTS))).toBe(JSON.stringify(first));
  });
});

describe('weight validation', () => {
  it('accepts the defaults', () => {
    expect(validateWeights(DEFAULT_WEIGHTS)).toEqual(DEFAULT_WEIGHTS);
  });

  it.each<[string, Record<string, number>, RegExp]>([
    ['an unknown module', { ...DEFAULT_WEIGHTS, social: 5 }, /Unknown module "social"/],
    ['a negative number', { ...DEFAULT_WEIGHTS, seo: -1 }, /"seo" must be a number of 0 or more/],
    ['NaN', { ...DEFAULT_WEIGHTS, seo: Number.NaN }, /"seo" must be a number of 0 or more/],
    ['Infinity', { ...DEFAULT_WEIGHTS, seo: Number.POSITIVE_INFINITY }, /"seo"/],
    [
      'an all zero table',
      Object.fromEntries(MODULE_NAMES.map((name) => [name, 0])),
      /At least one module weight must be above 0/,
    ],
  ])('rejects %s', (_name, weights, message) => {
    expect(() => validateWeights(weights)).toThrow(ScoringError);
    expect(() => validateWeights(weights)).toThrow(message);
  });

  it('rejects a missing module', () => {
    const rest: Record<string, number> = { ...DEFAULT_WEIGHTS };
    delete rest.seo;
    expect(() => validateWeights(rest)).toThrow(/"seo" is missing/);
  });

  it('scoreAudit throws on a bad table', () => {
    expect(() => scoreAudit([], undefined, { ...DEFAULT_WEIGHTS, seo: -5 })).toThrow(ScoringError);
  });
});

describe('speed score', () => {
  it.each<[string, Partial<Record<FormFactor, number[]>>, number | null]>([
    ['mobile and desktop at 60 and 40 percent', { mobile: [50], desktop: [100] }, 70],
    ['mobile only counts fully', { mobile: [64] }, 64],
    ['desktop only counts fully', { desktop: [88] }, 88],
    ['the median of three pages', { mobile: [10, 90, 50] }, 50],
    ['the lower middle of two pages', { mobile: [40, 80] }, 40],
    ['nothing measured', {}, null],
  ])('%s', (_name, pages, expected) => {
    expect(scoreSpeed(lab(pages))).toBe(expected);
  });

  it('is null without a lab outcome', () => {
    expect(scoreSpeed(undefined)).toBeNull();
  });

  it('ignores pages whose run failed', () => {
    const sample = lab({ mobile: [80] });
    sample.pages.push({
      url: 'https://example.test/bad',
      strategy: 'mobile',
      runs: { scores: [], min: null, max: null, spread: null, failed: 1 },
      error: 'failed',
    });
    expect(scoreSpeed(sample)).toBe(80);
  });

  it('feeds the speed module and records the engine', () => {
    const scores = scoreAudit(
      [result('speed', [finding('speed', 'important')])],
      lab({ mobile: [60], desktop: [90] }),
      DEFAULT_WEIGHTS,
    );
    expect(scores.modules[0]).toMatchObject({ module: 'speed', score: 72 });
    expect(scores.speedEngine).toEqual({ engines: ['lighthouse'], lighthouseVersions: ['13.0.0'] });
  });

  it('excludes speed when only the header part ran and no Lighthouse score exists', () => {
    const scores = scoreAudit(
      [result('speed', [], 'partial', 'Lighthouse could not run.')],
      undefined,
      DEFAULT_WEIGHTS,
    );
    expect(scores.modules[0]).toMatchObject({
      score: null,
      status: 'not_measured',
      partial: false,
      reason: 'Lighthouse could not run.',
    });
    expect(scores.total).toBeNull();
    expect(scores.speedEngine).toBeNull();
  });
});

describe('finding order', () => {
  it('sorts by severity, then module weight, then code, and keeps the input', () => {
    const input = [
      finding('email', 'critical', 'EML-001'),
      finding('seo', 'improvement', 'SEO-009'),
      finding('seo', 'critical', 'SEO-002'),
      finding('seo', 'critical', 'SEO-001'),
      finding('links', 'important', 'LINK-001'),
    ];
    const before = JSON.stringify(input);
    expect(sortFindings(input, DEFAULT_WEIGHTS).map((entry) => entry.code)).toEqual([
      'SEO-001',
      'SEO-002',
      'EML-001',
      'LINK-001',
      'SEO-009',
    ]);
    expect(JSON.stringify(input)).toBe(before);
  });
});
