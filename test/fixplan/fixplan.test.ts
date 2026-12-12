import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_WEIGHTS } from '../../src/config/defaults.js';
import {
  buildFixTasks,
  hasTaskSpec,
  priorityFor,
  renderFixPlan,
  type FixTask,
} from '../../src/fixplan/index.js';
import specs from '../../src/fixplan/tasks.json' with { type: 'json' };
import type { Finding, ModuleResult, ModuleStatus, Severity } from '../../src/model/finding.js';
import type { ModuleName } from '../../src/modules/names.js';
import { scoreAudit } from '../../src/scoring/index.js';

const DASHES = /[–—]/;

function finding(
  module: ModuleName,
  code: string,
  severity: Severity,
  evidence: string[] = ['https://example.test/a'],
  data: Finding['data'] = {},
): Finding {
  return { code, module, severity, evidence, data: { count: evidence.length, ...data } };
}

function result(
  module: ModuleName,
  findings: Finding[],
  status: ModuleStatus = 'measured',
  reason?: string,
): ModuleResult {
  return { module, status, findings, facts: {}, ...(reason !== undefined && { reason }) };
}

const tasksOf = (modules: ModuleResult[]): FixTask[] => buildFixTasks(modules, DEFAULT_WEIGHTS);

describe('task data', () => {
  const codes = [
    ...readFileSync('docs/checks.md', 'utf8').matchAll(/^\| ([A-Z0-9]+-\d{3}) \|/gm),
  ].map((match) => match[1] ?? '');

  it.each(codes)('%s has a task spec', (code) => {
    expect(hasTaskSpec(code)).toBe(true);
  });

  it('has no spec without a code', () => {
    expect(Object.keys(specs).sort()).toEqual([...codes].sort());
  });

  it('has complete specs with only known placeholders and no dashes or semicolons', () => {
    for (const [code, spec] of Object.entries(specs)) {
      expect(spec.title.length, code).toBeGreaterThan(0);
      expect(spec.steps.length, code).toBeGreaterThan(0);
      expect(spec.acceptance.length, code).toBeGreaterThan(0);
      const text = [spec.title, ...spec.steps, ...spec.acceptance].join('\n');
      expect(text, code).not.toMatch(DASHES);
      expect(text, code).not.toContain(';');
      for (const match of text.matchAll(/\{(\w+)\}/g))
        expect(['metric', 'ruleId', 'helpUrl'], code).toContain(match[1]);
    }
  });
});

describe('priority', () => {
  it.each<[Severity, number, string]>([
    ['critical', 20, 'P0'],
    ['critical', 6, 'P0'],
    ['important', 20, 'P1'],
    ['important', 6, 'P1'],
    ['improvement', 20, 'P2'],
    ['improvement', 10, 'P2'],
    ['improvement', 9, 'P3'],
    ['improvement', 6, 'P3'],
  ])('%s in a module of weight %i is %s', (severity, weight, expected) => {
    expect(priorityFor(severity, weight)).toBe(expected);
  });
});

describe('buildFixTasks', () => {
  const modules = [
    result('email', [finding('email', 'EML-009', 'improvement')]),
    result('seo', [
      finding('seo', 'SEO-004', 'important'), // needs user input
      finding('seo', 'SEO-007', 'important'),
      finding('seo', 'SEO-011', 'critical'),
    ]),
    result('links', [finding('links', 'LINK-012', 'improvement')]),
    result('ssl', [finding('ssl', 'SSL-010', 'important')]),
  ];

  it('orders by user input, priority, module weight and code, and numbers the tasks', () => {
    expect(tasksOf(modules).map((task) => [task.id, task.code, task.priority])).toEqual([
      ['T-001', 'SEO-011', 'P0'],
      ['T-002', 'SEO-007', 'P1'],
      ['T-003', 'SSL-010', 'P1'],
      ['T-004', 'LINK-012', 'P2'],
      ['T-005', 'EML-009', 'P3'],
      ['T-006', 'SEO-004', 'P1'],
    ]);
  });

  it('puts tasks that need user input last, whatever their priority', () => {
    const tasks = tasksOf(modules);
    const flags = tasks.map((task) => task.needsUserInput);
    expect(flags).toEqual([...flags].sort((a, b) => Number(a) - Number(b)));
    expect(tasks.at(-1)).toMatchObject({ code: 'SEO-004', needsUserInput: true });
  });

  it('gives each task a verify command with its id and an acceptance line for its code', () => {
    for (const task of tasksOf(modules)) {
      expect(task.verify).toBe(`/cwa verify ${task.id}`);
      expect(task.acceptance.at(-1)).toContain(task.code);
    }
  });

  it('is the same for the same input', () => {
    expect(JSON.stringify(tasksOf(modules))).toBe(JSON.stringify(tasksOf(modules)));
  });

  it('fills placeholders from the finding data', () => {
    const tasks = tasksOf([
      result('a11y', [
        finding('a11y', 'A11Y-001', 'important', ['https://example.test/'], {
          ruleId: 'color-contrast',
          impact: 'serious',
          help: 'Elements must meet minimum color contrast ratio thresholds',
          elements: 4,
          pages: 1,
          helpUrl: 'https://dequeuniversity.com/rules/axe/4.10/color-contrast',
        }),
      ]),
      result('speed', [
        finding('speed', 'SPD-002', 'important', ['x'], {
          metric: 'LCP',
          poor: 1,
          needsImprovement: 0,
        }),
      ]),
    ]);
    const text = JSON.stringify(tasks);
    expect(text).toContain('Fix the accessibility rule color-contrast');
    expect(text).toContain('https://dequeuniversity.com/rules/axe/4.10/color-contrast');
    expect(text).toContain('Improve LCP');
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it('keeps a finding with an unknown code as a task that needs the user', () => {
    const [task] = tasksOf([result('seo', [finding('seo', 'SEO-999', 'important')])]);
    expect(task).toMatchObject({ code: 'SEO-999', needsUserInput: true, title: 'Resolve SEO-999' });
  });
});

describe('renderFixPlan', () => {
  const render = (modules: ModuleResult[]): string => {
    const scores = scoreAudit(modules, undefined, DEFAULT_WEIGHTS);
    return renderFixPlan({
      domain: 'example.test',
      version: '1.2.3',
      tasks: tasksOf(modules),
      scores,
    });
  };

  it('starts with the rules of SCOPE section 8', () => {
    const text = render([result('seo', [finding('seo', 'SEO-007', 'important')])]);
    expect(text).toMatch(/^# FIX_PLAN for example\.test\n/);
    for (const rule of [
      'Work from top to bottom, one task at a time.',
      'Do not skip any task. If blocked, write the reason in the file and stop.',
      'Do not read or modify .env files, keys or secrets folders. Stay inside the open project folder.',
      'Tasks that need user input are placed last and are asked about, not guessed.',
      'When all tasks are done, run `/cwa recheck` and report the comparison.',
    ])
      expect(text).toContain(`- ${rule}`);
  });

  it('renders one task in the format of SCOPE section 8', () => {
    const text = render([
      result('seo', [
        finding('seo', 'SEO-004', 'important', ['https://example.test/services'], { count: 3 }),
      ]),
    ]);
    expect(text).toContain(
      [
        '### T-001 Add a meta description to every page',
        '',
        '- Status: [ ] open',
        '- Priority: P1',
        '- Module: seo',
        '- Finding: SEO-004',
        '- Needs user input: yes',
        '- Evidence:',
        '  - https://example.test/services',
        '  - and 2 more, see audit.json',
        '',
        'Why: 3 pages have no meta description.',
        '',
        'Steps:',
        '1. Open the template that renders each page in the evidence.',
      ].join('\n'),
    );
    expect(text).toContain(
      'Acceptance criteria:\n- Each listed page has exactly one meta description.',
    );
    expect(text).toContain('\nVerify: /cwa verify T-001\n');
  });

  it('says that nothing was found, without calling a half measured site clean', () => {
    const clean = render([result('seo', [])]);
    expect(clean).toContain('No tasks. The modules that were measured reported no findings.');
    expect(clean).not.toContain('## Not fully measured');

    const half = render([
      result('seo', []),
      result('a11y', [], 'not_measured', 'Chrome was not found.'),
      result('email', [], 'partial', 'DKIM is not measured.'),
    ]);
    expect(half).toContain('## Not fully measured');
    expect(half).toContain('- a11y: not measured. Chrome was not found.');
    expect(half).toContain('- email: partly measured. DKIM is not measured.');
    expect(half).toContain('does not mean the site is fine');
  });

  it('is deterministic and free of dashes', () => {
    const modules = [
      result('seo', [
        finding('seo', 'SEO-004', 'important'),
        finding('seo', 'SEO-011', 'critical'),
      ]),
      result('ssl', [finding('ssl', 'SSL-003', 'critical')]),
    ];
    expect(render(modules)).toBe(render(modules));
    expect(render(modules)).not.toMatch(DASHES);
  });
});
