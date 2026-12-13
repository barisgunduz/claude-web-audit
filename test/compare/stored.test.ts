import { describe, expect, it } from 'vitest';
import { MAX_AUDIT_BYTES, parseStoredAudit, StoredAuditError } from '../../src/compare/stored.js';

function audit(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: '1',
    tool: { name: 'claude-web-audit', version: '0.1.0' },
    domain: 'example.test',
    settings: {
      domain: 'example.test',
      pages: 10,
      modules: ['seo'],
      engine: 'lighthouse',
      runs: 3,
    },
    method: { speed: { runsPerPage: 3 }, axeVersion: null },
    crawl: {
      startedAt: '2026-12-01T10:00:00.000Z',
      pages: [{}, {}],
      limits: { pagesCapReached: true },
    },
    scores: {
      total: 80,
      coverage: 100,
      weights: { seo: 20 },
      speedEngine: { engines: ['lighthouse'], lighthouseVersions: ['13.6.0'] },
      modules: [{ module: 'seo', score: 80, status: 'measured', partial: false, reason: null }],
    },
    modules: [
      {
        module: 'seo',
        status: 'measured',
        findings: [
          { code: 'SEO-001', severity: 'critical', evidence: ['a', 'b'], data: { count: 7 } },
        ],
      },
    ],
    ...overrides,
  };
}

const parse = (value: unknown): ReturnType<typeof parseStoredAudit> =>
  parseStoredAudit(JSON.stringify(value));

describe('parseStoredAudit', () => {
  it('reads the fields a comparison needs', () => {
    const stored = parse(audit());
    expect(stored).toMatchObject({
      domain: 'example.test',
      date: '2026-12-01',
      total: 80,
      coverage: 100,
      pagesCrawled: 2,
      pageLimitReached: true,
      engines: ['lighthouse'],
      runsPerPage: 3,
    });
    expect(stored.modules[0]?.findings[0]).toEqual({
      code: 'SEO-001',
      module: 'seo',
      severity: 'critical',
      count: 7,
    });
    expect(stored.config).toMatchObject({
      pages: 10,
      engine: 'lighthouse',
      runs: 3,
      modules: ['seo'],
    });
  });

  it('counts the evidence when a finding has no count', () => {
    const modules = [
      {
        module: 'seo',
        findings: [{ code: 'SEO-002', severity: 'important', evidence: ['a', 'b', 'c'] }],
      },
    ];
    expect(parse(audit({ modules })).modules[0]?.findings[0]?.count).toBe(3);
  });

  it.each([
    ['not an object', '[]', 'is missing'],
    ['broken JSON', '{', 'not valid JSON'],
    [
      'an old schema',
      JSON.stringify(audit({ schemaVersion: '0-interim' })),
      'schema version 0-interim',
    ],
    [
      'a missing schema',
      JSON.stringify({ ...audit(), schemaVersion: undefined }),
      'schema version unknown',
    ],
    [
      'a bad date',
      JSON.stringify(audit({ crawl: { startedAt: 'yesterday', pages: [] } })),
      'not a date',
    ],
    [
      'an unknown module',
      JSON.stringify(audit({ modules: [{ module: 'nope', findings: [] }] })),
      'not a known module',
    ],
    [
      'a bad severity',
      JSON.stringify(
        audit({ modules: [{ module: 'seo', findings: [{ code: 'X', severity: 'huge' }] }] }),
      ),
      'unknown severity',
    ],
    [
      'a text score',
      JSON.stringify(audit({ scores: { ...(audit().scores as object), total: 'high' } })),
      'must be a number',
    ],
    [
      'bad settings',
      JSON.stringify(audit({ settings: { pages: -5 } })),
      'settings in the audit file are not valid',
    ],
  ])('refuses %s', (_name, text, message) => {
    expect(() => parseStoredAudit(text)).toThrow(StoredAuditError);
    expect(() => parseStoredAudit(text)).toThrow(message);
  });

  it.each([
    ['a domain', { domain: 'example.test\u001b[2J' }],
    ['a tool version', { tool: { name: 'x', version: '1.0\u001b]0;pwned\u0007' } }],
  ])('refuses %s with control characters, because it is printed', (_name, change) => {
    expect(() => parseStoredAudit(JSON.stringify(audit(change)))).toThrow(StoredAuditError);
  });

  it('drops engine names and task codes that are not plain labels', () => {
    const scores = {
      ...(audit().scores as object),
      speedEngine: { engines: ['lighthouse', 'psi\u001b[31m'], lighthouseVersions: ['13.6.0\n'] },
    };
    const fixTasks = [{ id: 'T-001', code: 'SEO-001\u001b[0m', module: 'seo', priority: 'P0' }];
    const stored = parse(audit({ scores, fixTasks }));
    expect(stored.engines).toEqual(['lighthouse']);
    expect(stored.lighthouseVersions).toEqual([]);
    expect(stored.fixTasks).toEqual([]);
  });

  it('reads the task list and drops entries that are not valid', () => {
    const fixTasks = [
      { id: 'T-001', code: 'SEO-001', module: 'seo', priority: 'P0' },
      { id: 'task one', code: 'SEO-002', module: 'seo', priority: 'P1' },
      { id: 'T-003', code: 'SEO-003', module: 'nope', priority: 'P1' },
      { id: 'T-004', code: 7, module: 'seo', priority: 'P1' },
      'T-005',
    ];
    expect(parse(audit({ fixTasks })).fixTasks).toEqual([
      { id: 'T-001', code: 'SEO-001', module: 'seo', priority: 'P0' },
    ]);
    expect(parse(audit()).fixTasks).toEqual([]);
  });

  it('refuses a file over the size limit before it parses it', () => {
    expect(() => parseStoredAudit(' '.repeat(MAX_AUDIT_BYTES + 1))).toThrow('too large');
  });

  it('does not repeat the file content in an error', () => {
    const text = JSON.stringify(audit({ domain: 7, secret: 'TEST_FAKE_TOKEN' }));
    expect(() => parseStoredAudit(text)).toThrow(StoredAuditError);
    try {
      parseStoredAudit(text);
    } catch (error) {
      expect(String(error)).not.toContain('TEST_FAKE_TOKEN');
    }
  });

  it('is not changed by prototype keys in the file', () => {
    const text = JSON.stringify(audit()).replace(
      '"weights":{"seo":20}',
      '"weights":{"seo":20,"__proto__":{"polluted":1},"constructor":4}',
    );
    try {
      parseStoredAudit(text);
    } catch {
      // A refusal is fine. The check below is what matters.
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
