import { describe, expect, it } from 'vitest';
import { compareAudits } from '../../src/compare/compare.js';
import { describeChange } from '../../src/compare/format.js';
import type { StoredAudit } from '../../src/compare/types.js';
import { finding, storedAudit, storedModule } from './helpers.js';

describe('compareAudits scores', () => {
  it('reports the change of the total and of each module', () => {
    const before = storedAudit({
      total: 70,
      modules: [storedModule('seo', 60), storedModule('speed', 90)],
    });
    const now = storedAudit({
      total: 80,
      modules: [storedModule('seo', 75), storedModule('speed', 85)],
    });
    const result = compareAudits(before, now);
    expect(result.total).toEqual({ before: 70, now: 80, delta: 10 });
    expect(result.modules.map((m) => [m.module, m.score.delta])).toEqual([
      ['seo', 15],
      ['speed', -5],
    ]);
    expect(result.caveats).toEqual([]);
  });

  it('never turns a module that was not measured into a drop to zero', () => {
    const before = storedAudit({ modules: [storedModule('seo', 80), storedModule('a11y', 90)] });
    const now = storedAudit({ modules: [storedModule('seo', 80), storedModule('a11y', null)] });
    const a11y = compareAudits(before, now).modules.find((m) => m.module === 'a11y');
    expect(a11y?.score).toEqual({ before: 90, now: null, delta: null });
    expect(a11y?.statusNow).toBe('not_measured');
  });

  it('keeps a null total without a delta', () => {
    const result = compareAudits(storedAudit({ total: 50 }), storedAudit({ total: null }));
    expect(result.total).toEqual({ before: 50, now: null, delta: null });
  });
});

describe('compareAudits findings', () => {
  const seo = (
    items: ReturnType<typeof finding>[],
    status: 'measured' | 'partial' | 'not_measured' = 'measured',
  ) =>
    storedAudit({
      modules: [storedModule('seo', status === 'not_measured' ? null : 80, items, status)],
    });

  it.each([
    {
      name: 'resolved',
      before: [finding('seo', 'SEO-001')],
      now: [],
      expected: { resolved: ['SEO-001'], added: [], changed: [], unconfirmed: [] },
    },
    {
      name: 'new',
      before: [],
      now: [finding('seo', 'SEO-002')],
      expected: { resolved: [], added: ['SEO-002'], changed: [], unconfirmed: [] },
    },
    {
      name: 'count changed',
      before: [finding('seo', 'SEO-003', 5)],
      now: [finding('seo', 'SEO-003', 2)],
      expected: { resolved: [], added: [], changed: ['SEO-003'], unconfirmed: [] },
    },
    {
      name: 'same',
      before: [finding('seo', 'SEO-004', 4)],
      now: [finding('seo', 'SEO-004', 4)],
      expected: { resolved: [], added: [], changed: [], unconfirmed: [] },
    },
  ])('classifies a finding that is $name', ({ before, now, expected }) => {
    const result = compareAudits(seo(before), seo(now));
    expect({
      resolved: result.resolved.map((f) => f.code),
      added: result.added.map((f) => f.code),
      changed: result.changed.map((f) => f.code),
      unconfirmed: result.unconfirmed.map((f) => f.code),
    }).toEqual(expected);
  });

  it('keeps the earlier count of a changed finding', () => {
    const result = compareAudits(
      seo([finding('seo', 'SEO-003', 5)]),
      seo([finding('seo', 'SEO-003', 2)]),
    );
    expect(result.changed[0]).toMatchObject({ code: 'SEO-003', before: 5, count: 2 });
  });

  it('does not call a finding resolved when its module was only partly measured now', () => {
    const result = compareAudits(seo([finding('seo', 'SEO-001')]), seo([], 'partial'));
    expect(result.resolved).toEqual([]);
    expect(result.unconfirmed.map((f) => f.code)).toEqual(['SEO-001']);
  });

  it('does not call a finding resolved when its module was not measured now', () => {
    const result = compareAudits(seo([finding('seo', 'SEO-001')]), seo([], 'not_measured'));
    expect(result.resolved).toEqual([]);
    expect(result.unconfirmed).toHaveLength(1);
  });

  it('does not call a finding new when its module was not measured before', () => {
    const result = compareAudits(seo([], 'not_measured'), seo([finding('seo', 'SEO-002')]));
    expect(result.added).toEqual([]);
  });

  it('orders by severity, then module, then code', () => {
    const before = storedAudit({
      modules: [
        storedModule('seo', 60, [
          finding('seo', 'SEO-009', 1, 'improvement'),
          finding('seo', 'SEO-001', 1, 'critical'),
          finding('seo', 'SEO-004', 1, 'important'),
        ]),
      ],
    });
    const result = compareAudits(before, storedAudit({ modules: [storedModule('seo', 100)] }));
    expect(result.resolved.map((f) => f.code)).toEqual(['SEO-001', 'SEO-004', 'SEO-009']);
  });

  it('gives the same output for the same input', () => {
    const before = seo([finding('seo', 'SEO-001')]);
    const now = seo([finding('seo', 'SEO-002')]);
    expect(compareAudits(before, now)).toEqual(compareAudits(before, now));
  });
});

describe('compareAudits caveats', () => {
  it.each<[string, Partial<StoredAudit>]>([
    ['toolVersion', { toolVersion: '0.2.0' }],
    ['engine', { engines: ['psi'] }],
    ['lighthouseVersion', { lighthouseVersions: ['12.0.0'] }],
    ['runs', { runsPerPage: 1 }],
    ['weights', { weights: { seo: 30, speed: 20 } }],
    ['pageLimit', { pageLimitReached: true }],
    ['modules', { modules: [storedModule('seo', 80), storedModule('speed', null)] }],
  ])('warns when %s differs', (code, change) => {
    const result = compareAudits(storedAudit(), storedAudit(change));
    expect(result.caveats.map((c) => c.code)).toContain(code);
    expect(result.caveats.every((c) => c.detail.length > 0)).toBe(true);
  });
});

describe('compareAudits speed', () => {
  it('lists the metrics that exist in both audits', () => {
    const metric = (value: number, url = 'https://example.test/') => ({
      strategy: 'mobile' as const,
      url,
      metric: 'lcp',
      value,
      display: `${value} ms`,
    });
    const result = compareAudits(
      storedAudit({ speedMetrics: [metric(3000)] }),
      storedAudit({ speedMetrics: [metric(2000), metric(1000, 'https://example.test/new')] }),
    );
    expect(result.speed).toHaveLength(1);
    expect(result.speed[0]).toMatchObject({ before: 3000, now: 2000, nowDisplay: '2000 ms' });
  });
});

describe('describeChange', () => {
  it.each([
    [{ before: 80, now: 90, delta: 10 }, 'was 80, +10'],
    [{ before: 80, now: 70, delta: -10 }, 'was 80, -10'],
    [{ before: 80, now: 80, delta: 0 }, 'was 80, 0'],
    [{ before: null, now: 80, delta: null }, 'was not measured'],
    [{ before: 80, now: null, delta: null }, 'was 80, not measured now'],
    [{ before: null, now: null, delta: null }, 'not measured in either audit'],
  ])('describes %j', (change, text) => {
    expect(describeChange(change)).toBe(text);
  });
});
