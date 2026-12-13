import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isSameSite, listAuditFolders, loadPreviousAudit } from '../../src/compare/load.js';
import { StoredAuditError } from '../../src/compare/stored.js';
import { rawAudit } from './helpers.js';

describe('isSameSite', () => {
  it.each([
    ['example.test', 'example.test', true],
    ['example.test', 'www.example.test', true],
    ['WWW.Example.Test', 'example.test', true],
    ['example.test', 'wwwexample.test', false],
    ['example.test', 'shop.example.test', false],
    ['www.example.test', 'www.example.org', false],
  ])('%s and %s give %s', (first, second, expected) => {
    expect(isSameSite(first, second)).toBe(expected);
  });
});

describe('stored audits of a site that is written under www', () => {
  let cwd = '';

  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), 'cwa-load-'));
    await mkdir(join(cwd, 'audits', 'www.example.test', '2026-12-01'), { recursive: true });
    await mkdir(join(cwd, 'audits', 'www.example.test', '2026-12-02'), { recursive: true });
    await writeFile(
      join(cwd, 'audits', 'www.example.test', '2026-12-02', 'audit.json'),
      JSON.stringify(rawAudit({ domain: 'www.example.test' })),
    );
  });

  afterEach(async () => {
    await rm(cwd, { recursive: true, force: true });
  });

  it('finds the audits when the domain is typed without www', async () => {
    const folders = await listAuditFolders('example.test', { out: 'audits', cwd });
    expect(folders.map((folder) => folder.slice(-10))).toEqual(['2026-12-02', '2026-12-01']);
  });

  it('finds the audits when the domain is typed with www', async () => {
    const folders = await listAuditFolders('www.example.test', { out: 'audits', cwd });
    expect(folders).toHaveLength(2);
  });

  it('merges both spellings and sorts by date, newest first', async () => {
    await mkdir(join(cwd, 'audits', 'example.test', '2026-12-03'), { recursive: true });
    const folders = await listAuditFolders('example.test', { out: 'audits', cwd });
    expect(folders.map((folder) => folder.slice(-10))).toEqual([
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
    ]);
  });

  it('does not read the folders of another site', async () => {
    expect(await listAuditFolders('other.test', { out: 'audits', cwd })).toEqual([]);
  });

  it('loads the newest audit for "last" when the domain has no www', async () => {
    const stored = await loadPreviousAudit('last', 'example.test', { out: 'audits', cwd });
    expect(stored.domain).toBe('www.example.test');
  });

  it('still refuses a stored audit of another site', async () => {
    await expect(loadPreviousAudit('last', 'other.test', { out: 'audits', cwd })).rejects.toThrow(
      StoredAuditError,
    );
  });
});
