import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AuditDeps } from '../../src/audit/deps.js';
import type { Io } from '../../src/cli/io.js';
import { createPrompter } from '../../src/cli/prompt.js';
import { run } from '../../src/cli/run.js';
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
const FAST = ['--delay', '0'];
let site: TestSite;
let folder: string;

beforeEach(async () => {
  site = await startTestSite(defectSite());
  folder = await mkdtemp(join(tmpdir(), 'cwa-commands-'));
});
afterEach(async () => {
  await site.close();
  await rm(folder, { recursive: true, force: true });
});

function deps(now = DAY_ONE, answers: string[] = []): AuditDeps {
  const queue = [...answers];
  return {
    fetchImpl: site.fetchImpl,
    tlsProbe: () => Promise.resolve(goodTls()),
    dns: fakeDns({}),
    now: () => now,
    cwd: folder,
    chrome: { source: 'none' },
    ask: () => Promise.resolve(queue.shift() ?? ''),
    doctor: {
      fetchImpl: () => Promise.resolve({ status: 200 }),
      findChrome: () => Promise.resolve({ source: 'none' as const }),
      nodeVersion: '26.0.0',
    },
  };
}

const auditPath = (day: string): string =>
  join(folder, 'audits', 'example.test', day, 'audit.json');
const readJson = async (path: string): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
const audit = (day: Date, extra: string[] = []) =>
  run(['example.test', ...FAST, ...extra], capture().io, NO_ENV, deps(day));

interface Task {
  id: string;
  code: string;
  module: string;
  priority: string;
}
const tasksOf = async (day: string): Promise<Task[]> =>
  (await readJson(auditPath(day))).fixTasks as Task[];

/** Adds a task to a stored audit, to test a verdict without depending on the test site. */
async function addTask(day: string, task: Task): Promise<void> {
  const stored = await readJson(auditPath(day));
  const tasks = stored.fixTasks as Task[];
  await writeFile(auditPath(day), JSON.stringify({ ...stored, fixTasks: [...tasks, task] }));
}

describe('audit.json fixTasks', () => {
  it('lists the ids of FIX_PLAN.md', async () => {
    await audit(DAY_ONE);
    const tasks = await tasksOf('2026-11-20');
    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks[0]).toMatchObject({ id: 'T-001' });
    const plan = await readFile(
      join(folder, 'audits', 'example.test', '2026-11-20', 'FIX_PLAN.md'),
      'utf8',
    );
    for (const task of tasks) expect(plan).toContain(`### ${task.id} `);
  });
});

describe('list', () => {
  it('lists the stored audits, newest first', async () => {
    await audit(DAY_ONE);
    await audit(DAY_TWO);
    const output = capture();
    expect(await run(['list', 'example.test'], output.io, NO_ENV, deps())).toBe(0);
    const lines = output.out().trimEnd().split('\n');
    expect(lines[0]).toBe('Stored audits of example.test in ./audits:');
    expect(lines[1]).toMatch(/^ {2}2026-11-21 {2}total \d+ of 100 {2}coverage \d+% {2}\d+ pages/);
    expect(lines[2]).toContain('2026-11-20');
  });

  it('uses the only stored domain when none is given', async () => {
    await audit(DAY_ONE);
    const output = capture();
    expect(await run(['list'], output.io, NO_ENV, deps())).toBe(0);
    expect(output.out()).toContain('Stored audits of example.test');
  });

  it('uses the domain of the config file', async () => {
    await writeFile(join(folder, 'cwa.config.json'), JSON.stringify({ domain: 'other.test' }));
    const output = capture();
    expect(await run(['list'], output.io, NO_ENV, deps())).toBe(0);
    expect(output.out()).toBe('No audits of other.test were found in ./audits.\n');
  });

  it('asks for a domain when there is nothing to go on', async () => {
    const output = capture();
    expect(await run(['list'], output.io, NO_ENV, deps())).toBe(1);
    expect(output.err()).toContain('A domain is required');
  });

  it('shows an audit that cannot be read and still lists the others', async () => {
    await audit(DAY_ONE);
    await mkdir(join(folder, 'audits', 'example.test', '2026-11-22'));
    await writeFile(join(folder, 'audits', 'example.test', '2026-11-22', 'audit.json'), '{ nope');
    const output = capture();
    await run(['list', 'example.test'], output.io, NO_ENV, deps());
    expect(output.out()).toContain('2026-11-22  cannot be read. The audit file is not valid JSON.');
    expect(output.out()).toContain('2026-11-20  total');
    expect(output.out()).not.toContain('nope');
  });

  it('ignores folders that are not dates', async () => {
    await audit(DAY_ONE);
    await mkdir(join(folder, 'audits', 'example.test', 'notes'));
    const output = capture();
    await run(['list', 'example.test'], output.io, NO_ENV, deps());
    expect(output.out()).not.toContain('notes');
  });
});

describe('fix', () => {
  it('names the plan, counts the tasks by priority and tells Claude what to do', async () => {
    await audit(DAY_ONE);
    const output = capture();
    expect(await run(['fix'], output.io, NO_ENV, deps())).toBe(0);
    const plan = join(folder, 'audits', 'example.test', '2026-11-20', 'FIX_PLAN.md');
    const [first, second, third] = output.out().trimEnd().split('\n');
    expect(first).toBe(`Fix plan: ${plan}`);
    expect(second).toMatch(/^Tasks: \d+ \(P\d \d+.*\)\. The first one is T-001\.$/);
    expect(third).toContain(`Work through ${plan} from top to bottom`);
    expect(third).toContain('cwa verify <task-id>');
  });

  it('takes a date or a folder', async () => {
    await audit(DAY_ONE);
    await audit(DAY_TWO);
    const dated = capture();
    await run(['fix', '2026-11-20'], dated.io, NO_ENV, deps());
    expect(dated.out()).toContain('2026-11-20/FIX_PLAN.md');
    const byPath = capture();
    await run(
      ['fix', join(folder, 'audits', 'example.test', '2026-11-21')],
      byPath.io,
      NO_ENV,
      deps(),
    );
    expect(byPath.out()).toContain('2026-11-21/FIX_PLAN.md');
  });

  it('exits 1 when the audit was written without a plan', async () => {
    await audit(DAY_ONE, ['--no-fix-plan']);
    const output = capture();
    expect(await run(['fix'], output.io, NO_ENV, deps())).toBe(1);
    expect(output.err()).toContain('FIX_PLAN.md was not found');
  });

  it('exits 1 for a date that has no audit', async () => {
    await audit(DAY_ONE);
    const output = capture();
    expect(await run(['fix', '2026-01-01'], output.io, NO_ENV, deps())).toBe(1);
    expect(output.err()).toContain('No audit of example.test from 2026-01-01');
  });
});

describe('verify', () => {
  it('says a task is not fixed while its finding is still there, and exits 3', async () => {
    await audit(DAY_ONE);
    const [task] = await tasksOf('2026-11-20');
    const output = capture();
    expect(await run(['verify', task?.id ?? '', ...FAST], output.io, NO_ENV, deps(DAY_TWO))).toBe(
      3,
    );
    expect(output.out()).toContain(`${task?.id} (${task?.code}) is not fixed yet.`);
  });

  it('passes when the finding is gone from a fully measured module, and exits 0', async () => {
    await audit(DAY_ONE);
    await addTask('2026-11-20', { id: 'T-900', code: 'SSL-002', module: 'ssl', priority: 'P1' });
    const output = capture();
    expect(await run(['verify', 't-900', ...FAST], output.io, NO_ENV, deps(DAY_TWO))).toBe(0);
    expect(output.out()).toBe(
      'T-900 (SSL-002) passed. The finding is gone in a new measurement of ssl.\n',
    );
  });

  it('does not call a module that was not measured a pass, and exits 4', async () => {
    await audit(DAY_ONE);
    await addTask('2026-11-20', { id: 'T-901', code: 'A11Y-001', module: 'a11y', priority: 'P1' });
    const output = capture();
    expect(await run(['verify', 'T-901', ...FAST], output.io, NO_ENV, deps(DAY_TWO))).toBe(4);
    expect(output.out()).toContain('T-901 (A11Y-001) could not be verified.');
  });

  it('measures only the module of the task and writes nothing', async () => {
    await audit(DAY_ONE);
    await addTask('2026-11-20', { id: 'T-900', code: 'SSL-002', module: 'ssl', priority: 'P1' });
    const before = await readFile(auditPath('2026-11-20'), 'utf8');
    site.requests.length = 0;
    await run(['verify', 'T-900', ...FAST], capture().io, NO_ENV, deps(DAY_TWO));
    expect(await readFile(auditPath('2026-11-20'), 'utf8')).toBe(before);
    expect(await readdir(join(folder, 'audits', 'example.test'))).toEqual(['2026-11-20']);
    expect(site.requests.some((request) => request.url.includes('/external'))).toBe(false);
  });

  it.each([
    ['not a task id', ['verify', 'fix-me'], 'is not a task id such as T-001'],
    ['a task that is not in the audit', ['verify', 'T-777'], 'has no task T-777'],
  ])('exits 1 for %s', async (_name, argv, message) => {
    await audit(DAY_ONE);
    const output = capture();
    expect(await run([...argv, ...FAST], output.io, NO_ENV, deps(DAY_TWO))).toBe(1);
    expect(output.err()).toContain(message);
  });

  it('exits 1 without an earlier audit and makes no request', async () => {
    const output = capture();
    expect(await run(['verify', 'T-001'], output.io, NO_ENV, deps())).toBe(1);
    expect(output.err()).toContain('A domain is required');
    expect(site.requests).toEqual([]);
  });

  it('asks for a new audit when the stored one has no task list', async () => {
    await audit(DAY_ONE);
    const stored = await readJson(auditPath('2026-11-20'));
    delete stored.fixTasks;
    await writeFile(auditPath('2026-11-20'), JSON.stringify(stored));
    const output = capture();
    expect(await run(['verify', 'T-001', ...FAST], output.io, NO_ENV, deps(DAY_TWO))).toBe(1);
    expect(output.err()).toContain('does not list its tasks');
  });
});

describe('init', () => {
  const configPath = (): string => join(folder, 'cwa.config.json');

  it('writes a config from the answers', async () => {
    const output = capture();
    const answers = ['Example.Test', 'Jane Doe', 'tr', '40'];
    expect(await run(['init'], output.io, NO_ENV, deps(DAY_ONE, answers))).toBe(0);
    expect(JSON.parse(await readFile(configPath(), 'utf8'))).toEqual({
      domain: 'example.test',
      pages: 40,
      prepared_by: 'Jane Doe',
      report_language: 'tr',
    });
    expect(output.out()).toBe(`Wrote ${configPath()}. Run: cwa example.test\n`);
  });

  it('uses the defaults for empty answers and leaves out an empty name', async () => {
    await run(['init'], capture().io, NO_ENV, deps(DAY_ONE, ['example.test', '', '', '']));
    expect(JSON.parse(await readFile(configPath(), 'utf8'))).toEqual({
      domain: 'example.test',
      pages: 150,
      report_language: 'en',
    });
  });

  it.each([
    ['a domain that is not valid', ['not a domain', '', '', ''], 'Not a valid domain'],
    ['a page limit that is not a number', ['example.test', '', '', 'many'], '"pages"'],
    ['a page limit of zero', ['example.test', '', '', '0'], '"pages"'],
    [
      'a language that is not a code',
      ['example.test', '', 'english please', ''],
      '"report_language"',
    ],
  ])('exits 1 and writes nothing for %s', async (_name, answers, message) => {
    const output = capture();
    expect(await run(['init'], output.io, NO_ENV, deps(DAY_ONE, answers))).toBe(1);
    expect(output.err()).toContain(message);
    await expect(readFile(configPath(), 'utf8')).rejects.toThrow();
  });

  it('does not replace an existing file unless the answer is yes', async () => {
    await writeFile(configPath(), '{"domain":"keep.test"}');
    const no = capture();
    expect(await run(['init'], no.io, NO_ENV, deps(DAY_ONE, ['', 'example.test']))).toBe(0);
    expect(no.out()).toBe('Nothing was changed.\n');
    expect(await readFile(configPath(), 'utf8')).toBe('{"domain":"keep.test"}');
    await run(['init'], capture().io, NO_ENV, deps(DAY_ONE, ['y', 'example.test', '', '', '']));
    expect(JSON.parse(await readFile(configPath(), 'utf8'))).toMatchObject({
      domain: 'example.test',
    });
  });

  it('writes to the file given with --config', async () => {
    const path = join(folder, 'site.json');
    await run(
      ['init', '--config', path],
      capture().io,
      NO_ENV,
      deps(DAY_ONE, ['example.test', '', '', '']),
    );
    expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({ domain: 'example.test' });
  });
});

describe('createPrompter', () => {
  it('reads the answers line by line and answers empty after the input ends', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const prompter = createPrompter(input, output);
    input.write('first\nsecond\n');
    input.end();
    expect(await prompter.ask('a? ')).toBe('first');
    expect(await prompter.ask('b? ')).toBe('second');
    expect(await prompter.ask('c? ')).toBe('');
    prompter.close();
  });
});
