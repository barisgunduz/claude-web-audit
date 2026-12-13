import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AuditDeps } from '../../src/audit/deps.js';
import type { Io } from '../../src/cli/io.js';
import { run } from '../../src/cli/run.js';
import { MAX_AUDIT_BYTES } from '../../src/compare/stored.js';
import type { Comparison } from '../../src/compare/types.js';
import { fakeDns, goodTls } from '../support/builders.js';
import { defectSite } from '../support/defect-site.js';
import { startTestSite, type TestSite } from '../support/test-site.js';

function capture(): { io: Io; out: () => string; err: () => string } {
  let out = '';
  let err = '';
  return {
    io: {
      stdout: (text) => {
        out += text;
      },
      stderr: (text) => {
        err += text;
      },
    },
    out: () => out,
    err: () => err,
  };
}

const NO_ENV: NodeJS.ProcessEnv = {};
const DAY_ONE = new Date('2026-11-20T10:00:00Z');
const DAY_TWO = new Date('2026-11-21T10:00:00Z');
let site: TestSite;
let folder: string;

beforeEach(async () => {
  site = await startTestSite(defectSite());
  folder = await mkdtemp(join(tmpdir(), 'cwa-compare-'));
});
afterEach(async () => {
  await site.close();
  await rm(folder, { recursive: true, force: true });
});

function deps(now: Date): AuditDeps {
  return {
    fetchImpl: site.fetchImpl,
    tlsProbe: () => Promise.resolve(goodTls()),
    dns: fakeDns({}),
    now: () => now,
    cwd: folder,
    chrome: { source: 'none' },
    doctor: {
      fetchImpl: () => Promise.resolve({ status: 200 }),
      findChrome: () => Promise.resolve({ source: 'none' as const }),
      nodeVersion: '26.0.0',
    },
  };
}

const auditFile = (day: string): string =>
  join(folder, 'audits', 'example.test', day, 'audit.json');
const readJson = async (path: string): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
const FAST = ['--delay', '0', '--no-fix-plan'];

describe('audit --compare', () => {
  it('writes no comparison block without the flag', async () => {
    await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    expect(await readJson(auditFile('2026-11-20'))).not.toHaveProperty('comparison');
  });

  it('compares with the newest earlier audit and keeps the summary at 10 lines', async () => {
    await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    const output = capture();
    expect(
      await run(['example.test', ...FAST, '--compare', 'last'], output.io, NO_ENV, deps(DAY_TWO)),
    ).toBe(0);
    expect(output.out().trimEnd().split('\n').length).toBeLessThanOrEqual(10);
    expect(output.out()).toMatch(
      /Total score: \d+ of 100, coverage \d+% \(was \d+, 0 since 2026-11-20\)/,
    );
    const comparison = (await readJson(auditFile('2026-11-21'))).comparison as Comparison;
    expect(comparison.previous.date).toBe('2026-11-20');
    expect(comparison.total.delta).toBe(0);
    expect(comparison.resolved).toEqual([]);
    expect(comparison.added).toEqual([]);
    expect(comparison.caveats).toEqual([]);
  });

  it('reads the earlier file before an audit of the same day overwrites it', async () => {
    await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    await run(['example.test', ...FAST, '--compare', 'last'], capture().io, NO_ENV, deps(DAY_ONE));
    const comparison = (await readJson(auditFile('2026-11-20'))).comparison as Comparison;
    expect(comparison.previous.date).toBe('2026-11-20');
  });

  it('marks a module that was left out as not measured, not as a drop', async () => {
    await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    await run(
      ['example.test', ...FAST, '--skip', 'seo', '--compare', 'last'],
      capture().io,
      NO_ENV,
      deps(DAY_TWO),
    );
    const comparison = (await readJson(auditFile('2026-11-21'))).comparison as Comparison;
    const seo = comparison.modules.find((entry) => entry.module === 'seo');
    expect(seo?.score.now).toBeNull();
    expect(seo?.score.delta).toBeNull();
    expect(comparison.resolved.some((finding) => finding.module === 'seo')).toBe(false);
    expect(comparison.unconfirmed.some((finding) => finding.module === 'seo')).toBe(true);
    expect(comparison.caveats.map((caveat) => caveat.code)).toContain('modules');
  });

  it('accepts a folder path', async () => {
    await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    await run(
      ['example.test', ...FAST, '--compare', join(folder, 'audits', 'example.test', '2026-11-20')],
      capture().io,
      NO_ENV,
      deps(DAY_TWO),
    );
    expect(await readJson(auditFile('2026-11-21'))).toHaveProperty('comparison');
  });

  it('still writes the audit and says why when there is nothing to compare with', async () => {
    const output = capture();
    expect(
      await run(['example.test', ...FAST, '--compare', 'last'], output.io, NO_ENV, deps(DAY_ONE)),
    ).toBe(0);
    expect(output.err()).toContain('No comparison was made. No earlier audit of example.test');
    expect(await readJson(auditFile('2026-11-20'))).not.toHaveProperty('comparison');
  });

  it.each([
    ['not valid JSON', '{ nope', 'not valid JSON'],
    ['another schema', JSON.stringify({ schemaVersion: '9' }), 'schema version 9'],
    [
      'no scores',
      JSON.stringify({ schemaVersion: '1', tool: { version: '1' }, domain: 'example.test' }),
      'not valid',
    ],
  ])('refuses a stored file that is %s', async (_name, text, message) => {
    const bad = join(folder, 'bad');
    await mkdir(bad);
    await writeFile(join(bad, 'audit.json'), text);
    const output = capture();
    expect(
      await run(['example.test', ...FAST, '--compare', bad], output.io, NO_ENV, deps(DAY_ONE)),
    ).toBe(0);
    expect(output.err()).toContain('No comparison was made.');
    expect(output.err()).toContain(message);
    expect(output.err()).not.toContain('nope');
  });

  it('refuses a stored file that is too large', async () => {
    const big = join(folder, 'big');
    await mkdir(big);
    await writeFile(join(big, 'audit.json'), ' '.repeat(MAX_AUDIT_BYTES + 1));
    const output = capture();
    await run(['example.test', ...FAST, '--compare', big], output.io, NO_ENV, deps(DAY_ONE));
    expect(output.err()).toContain('too large');
  });

  it('refuses an audit of another domain', async () => {
    await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    const stored = await readJson(auditFile('2026-11-20'));
    const other = join(folder, 'other');
    await mkdir(other);
    await writeFile(join(other, 'audit.json'), JSON.stringify({ ...stored, domain: 'other.test' }));
    const output = capture();
    await run(['example.test', ...FAST, '--compare', other], output.io, NO_ENV, deps(DAY_TWO));
    expect(output.err()).toContain('is for other.test, not example.test');
  });

  it('does not follow a path outside the audit file when it is a directory without audit.json', async () => {
    const empty = join(folder, 'empty');
    await mkdir(empty);
    const output = capture();
    await run(['example.test', ...FAST, '--compare', empty], output.io, NO_ENV, deps(DAY_ONE));
    expect(output.err()).toContain('No audit file could be read');
  });
});

describe('recheck', () => {
  it('runs again with the stored settings and compares with the last audit', async () => {
    await run(
      ['example.test', ...FAST, '--pages', '3', '--skip', 'email'],
      capture().io,
      NO_ENV,
      deps(DAY_ONE),
    );
    const output = capture();
    expect(
      await run(
        ['recheck', 'example.test', '--delay', '0', '--no-fix-plan'],
        output.io,
        NO_ENV,
        deps(DAY_TWO),
      ),
    ).toBe(0);
    const audit = await readJson(auditFile('2026-11-21'));
    expect((audit.crawl as { pages: unknown[] }).pages).toHaveLength(3);
    expect((audit.modules as { module: string }[]).map((entry) => entry.module)).not.toContain(
      'email',
    );
    expect((audit.comparison as Comparison).previous.date).toBe('2026-11-20');
    expect(output.out()).toContain('since 2026-11-20');
  });

  it('lets an option on the command line win over the stored setting', async () => {
    await run(['example.test', ...FAST, '--pages', '3'], capture().io, NO_ENV, deps(DAY_ONE));
    await run(
      ['recheck', 'example.test', '--delay', '0', '--no-fix-plan', '--pages', '2'],
      capture().io,
      NO_ENV,
      deps(DAY_TWO),
    );
    expect(
      ((await readJson(auditFile('2026-11-21'))).crawl as { pages: unknown[] }).pages,
    ).toHaveLength(2);
  });

  it('exits 1 when there is no earlier audit', async () => {
    const output = capture();
    expect(await run(['recheck', 'example.test'], output.io, NO_ENV, deps(DAY_TWO))).toBe(1);
    expect(output.err()).toContain('No earlier audit of example.test');
    expect(site.requests).toEqual([]);
  });
});

describe('compare command', () => {
  it('prints the comparison of two stored audits', async () => {
    await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    await run(['example.test', ...FAST, '--skip', 'seo'], capture().io, NO_ENV, deps(DAY_TWO));
    const output = capture();
    const base = join(folder, 'audits', 'example.test');
    expect(
      await run(
        ['compare', join(base, '2026-11-20'), join(base, '2026-11-21')],
        output.io,
        NO_ENV,
        deps(DAY_TWO),
      ),
    ).toBe(0);
    expect(output.out()).toContain('example.test: 2026-11-20 compared with 2026-11-21');
    expect(output.out()).toContain('seo: not measured now');
    expect(output.out()).toContain('Not confirmed');
    expect(site.requests.length).toBeGreaterThan(0);
  });

  it('exits 1 for a path without an audit', async () => {
    const output = capture();
    expect(
      await run(
        ['compare', join(folder, 'a'), join(folder, 'b')],
        output.io,
        NO_ENV,
        deps(DAY_TWO),
      ),
    ).toBe(1);
    expect(output.err()).toContain('No audit file could be read');
  });
});

describe('audit --fail-under', () => {
  async function totalScore(): Promise<number> {
    const written = await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE));
    expect(written).toBe(0);
    const scores = (await readJson(auditFile('2026-11-20'))).scores as { total: number };
    return scores.total;
  }

  it('exits 0 when the total reaches the limit, and 5 one point above it', async () => {
    const total = await totalScore();
    await rm(join(folder, 'audits'), { recursive: true, force: true });
    const atLimit = capture();
    expect(
      await run(
        ['example.test', ...FAST, '--fail-under', String(total)],
        atLimit.io,
        NO_ENV,
        deps(DAY_ONE),
      ),
    ).toBe(0);
    const above = capture();
    expect(
      await run(
        ['example.test', ...FAST, '--fail-under', String(total + 1)],
        above.io,
        NO_ENV,
        deps(DAY_ONE),
      ),
    ).toBe(5);
    expect(above.err()).toContain(
      `The total score is ${total}, which is below the limit of ${total + 1}`,
    );
  });

  it('still writes the audit when the score is below the limit', async () => {
    const output = capture();
    expect(
      await run(['example.test', ...FAST, '--fail-under', '100'], output.io, NO_ENV, deps(DAY_ONE)),
    ).toBe(5);
    expect(await readJson(auditFile('2026-11-20'))).toHaveProperty('scores');
    expect(output.out()).toContain('Total score:');
  });

  it('does not fail without the flag', async () => {
    expect(await run(['example.test', ...FAST], capture().io, NO_ENV, deps(DAY_ONE))).toBe(0);
  });
});

describe('audit with an output folder that cannot be used', () => {
  it('stops with a clear error before the crawl starts', async () => {
    await writeFile(join(folder, 'audits'), 'a file, not a folder');
    let requests = 0;
    const counting = deps(DAY_ONE);
    const output = capture();
    const code = await run(['example.test', ...FAST], output.io, NO_ENV, {
      ...counting,
      fetchImpl: (...args) => {
        requests += 1;
        return site.fetchImpl(...args);
      },
    });
    expect(code).toBe(1);
    expect(output.err()).toContain('The output folder "./audits" cannot be written');
    expect(requests).toBe(0);
  });
});
