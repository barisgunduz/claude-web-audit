import { chmod, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureOutputFolder } from '../src/audit/output.js';
import { InputError } from '../src/crawler/url.js';

describe('ensureOutputFolder', () => {
  let cwd = '';

  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), 'cwa-out-'));
  });

  afterEach(async () => {
    await chmod(join(cwd, 'locked'), 0o755).catch(() => undefined);
    await rm(cwd, { recursive: true, force: true });
  });

  it('creates a missing folder, nested ones included', async () => {
    await ensureOutputFolder('audits/deep', cwd);
    expect((await stat(join(cwd, 'audits', 'deep'))).isDirectory()).toBe(true);
  });

  it('accepts a folder that already exists', async () => {
    await ensureOutputFolder('audits', cwd);
    await expect(ensureOutputFolder('audits', cwd)).resolves.toBeUndefined();
  });

  it('refuses a path that is a file, and names the folder and the reason code', async () => {
    await writeFile(join(cwd, 'audits'), 'not a folder');
    const attempt = ensureOutputFolder('audits', cwd);
    await expect(attempt).rejects.toThrow(InputError);
    await expect(attempt).rejects.toThrow(/"audits" cannot be written \(\w+\)\. Choose another/);
  });

  it.skipIf(process.getuid?.() === 0)('refuses a folder that cannot be written', async () => {
    await ensureOutputFolder('locked', cwd);
    await chmod(join(cwd, 'locked'), 0o555);
    await expect(ensureOutputFolder('locked', cwd)).rejects.toThrow(/cannot be written \(EACCES\)/);
  });

  it('does not put the absolute path in the message', async () => {
    await writeFile(join(cwd, 'audits'), 'not a folder');
    await expect(ensureOutputFolder('audits', cwd)).rejects.not.toThrow(cwd);
  });
});
