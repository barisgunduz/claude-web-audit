import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditRun } from '../../src/audit/run.js';
import type { Comparison } from '../../src/compare/types.js';
import type { LabOutcome, LabPageResult } from '../../src/engines/measure.js';
import type { FormFactor } from '../../src/engines/types.js';
import type { Finding, ModuleResult, ModuleStatus, Severity } from '../../src/model/finding.js';
import type { ModuleName } from '../../src/modules/names.js';
import { cardHtml } from '../../src/report/card.js';
import { barHtml, gaugeSvg, scoreTone } from '../../src/report/components.js';
import { esc } from '../../src/report/html.js';
import {
  buildReportModel,
  planJobs,
  writeReports,
  type RenderJob,
} from '../../src/report/index.js';
import { reportHtml } from '../../src/report/report.js';
import { socialHtml } from '../../src/report/social.js';
import { scoreAudit } from '../../src/scoring/index.js';
import { makeCrawl, makeSettings, NOW } from '../support/builders.js';
import { labResult } from '../support/lab.js';

const ATTACK = '<script>alert(1)</script>"><img src=x onerror=alert(2)>';

function finding(
  module: ModuleName,
  code: string,
  severity: Severity,
  evidence: string[] = ['https://example.test/a'],
): Finding {
  return { code, module, severity, evidence, data: { count: evidence.length } };
}

function result(
  module: ModuleName,
  findings: Finding[] = [],
  status: ModuleStatus = 'measured',
  reason?: string,
): ModuleResult {
  return { module, status, findings, facts: {}, ...(reason !== undefined && { reason }) };
}

function lab(strategy: FormFactor, performance: number, lcp = 1500): LabOutcome {
  const page: LabPageResult = {
    url: 'https://example.test/',
    strategy,
    engine: 'lighthouse',
    result: labResult({
      formFactor: strategy,
      categories: { performance, accessibility: 90, 'best-practices': 90, seo: 90 },
      metrics: {
        fcp: { value: 1000, unit: 'millisecond', display: '1.0 s' },
        lcp: { value: lcp, unit: 'millisecond', display: `${lcp} ms` },
        tbt: { value: 100, unit: 'millisecond', display: '100 ms' },
        cls: { value: 0.01, unit: 'unitless', display: '0.01' },
        speedIndex: { value: 2000, unit: 'millisecond', display: '2.0 s' },
      },
    }),
    runs: { scores: [performance], min: performance, max: performance, spread: 0, failed: 0 },
  };
  return {
    status: 'measured',
    pages: [page],
    method: {
      requestedEngine: 'lighthouse',
      runsPerPage: 1,
      strategies: [strategy],
      pages: 1,
      enginesUsed: ['lighthouse'],
      fallbacks: 0,
      lighthouseVersions: ['13.6.0'],
      throttling: ['simulate'],
    },
  };
}

function makeRun(modules: ModuleResult[], labOutcome?: LabOutcome): AuditRun {
  const settings = makeSettings();
  return {
    crawl: makeCrawl(),
    modules,
    scores: scoreAudit(modules, labOutcome, settings.weights),
    ...(labOutcome && { lab: labOutcome }),
  };
}

const FULL = [
  result('seo', [finding('seo', 'SEO-004', 'important', [ATTACK])]),
  result('ssl'),
  result('speed', [finding('speed', 'SPD-022', 'important', ['x'])]),
  result('a11y', [], 'not_measured', 'Chrome was not found.'),
  result('email', [], 'partial', 'DKIM is not measured.'),
];

const model = (settings = makeSettings(), run = makeRun(FULL, lab('mobile', 80, 3000))) =>
  buildReportModel(run, settings, '1.2.3', NOW);

describe('components', () => {
  it.each<[number | null, string]>([
    [100, 'ok'],
    [90, 'ok'],
    [89, 'warn'],
    [50, 'warn'],
    [49, 'bad'],
    [0, 'bad'],
    [null, 'none'],
  ])('gives the score %s the tone %s', (score, tone) => {
    expect(scoreTone(score)).toBe(tone);
  });

  it('draws an empty ring and a dash for a score that is null', () => {
    const svg = gaugeSvg(null, { size: 100, stroke: 10 });
    expect(svg).toContain('stroke-dasharray="0.00 ');
    expect(svg).toContain('>-</text>');
    expect(svg).toContain('tone-none');
  });

  it('keeps ratios inside the bar', () => {
    expect(barHtml(2, 'ok')).toContain('width:100.00%');
    expect(barHtml(-1, 'ok')).toContain('width:0.00%');
    expect(barHtml(0.5, 'ok', 0.25)).toContain('left:25.00%');
  });

  it('escapes the five HTML characters', () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('untrusted text', () => {
  const documents = (): string[] => {
    const value = model();
    return [reportHtml(value), cardHtml(value), ...socialHtml(value)];
  };

  it('never lets text from the site into the markup', () => {
    const report = reportHtml(model());
    expect(report).not.toContain('<script');
    expect(report).not.toContain('<img');
    expect(report).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('escapes the prepared by name', () => {
    const value = model(makeSettings({ preparedBy: '<b>Ada</b>' }));
    for (const html of [reportHtml(value), cardHtml(value)]) {
      expect(html).not.toContain('<b>Ada');
      expect(html).toContain('&lt;b&gt;Ada&lt;/b&gt;');
    }
  });

  it('has a policy that allows no script and no network, and loads nothing from outside', () => {
    for (const html of documents()) {
      expect(html).toContain("default-src 'none'");
      expect(html).not.toMatch(/<script|<link|<iframe|<object|<embed/i);
      expect(html).not.toMatch(/(src|href)=["']https?:/i);
      expect(html).not.toMatch(/url\((?!data:)/i);
    }
  });
});

describe('not measured and partial modules', () => {
  it('never reads as clean', () => {
    const html = reportHtml(model());
    expect(html).toContain('This module was not measured.');
    expect(html).toContain('Chrome was not found.');
    expect(html).toContain(
      'No findings in the part that was measured. The module was not fully measured.',
    );
    expect(html).toContain('Some modules were not fully measured');
    expect(html).toContain('Modules that were not fully measured');
  });

  it('says in the method notes that a stopped crawl did not see every page', () => {
    const base = makeCrawl();
    const stopped = makeCrawl({ limits: { ...base.limits, stopped: true } });
    const run: AuditRun = { ...makeRun(FULL, lab('mobile', 80, 3000)), crawl: stopped };
    expect(reportHtml(model(makeSettings(), run))).toContain(
      'The crawl was stopped before it finished, so some pages were not checked.',
    );
    expect(reportHtml(model())).not.toContain('The crawl was stopped');
  });

  it('shows the reason of a not measured module in Turkish when the report is Turkish', () => {
    const run = makeRun([
      result('a11y', [], 'not_measured', 'a11y.run: There are no crawled HTML pages to test.'),
    ]);
    const html = reportHtml(model(makeSettings({ language: 'tr' }), run));
    expect(html).toContain('a11y.run: Test edilecek taranmış HTML sayfası yok.');
    expect(reportHtml(model(makeSettings(), run))).toContain(
      'a11y.run: There are no crawled HTML pages to test.',
    );
  });

  it('only says "No findings." for a module that was fully measured', () => {
    const html = reportHtml(model());
    const ssl = html.slice(html.indexOf('<h3>SSL</h3>'));
    expect(ssl.slice(0, 300)).toContain('No findings.');
    const a11y = html.slice(html.indexOf('<h3>Accessibility</h3>'));
    expect(a11y.slice(0, 300)).not.toContain('No findings.');
  });

  it('marks them on the card and the social image, and does not draw a bar for them', () => {
    const card = cardHtml(model());
    expect(card).toContain('Not measured');
    expect(card).toContain('<p class="legend">* Partly measured</p>');
    expect(card).toMatch(
      /row off"><span class="name">Accessibility<\/span><div class="bar tone-none"><span class="fill" style="width:0.00%"/,
    );
    expect(socialHtml(model())[2]).toContain('Not measured');
  });

  it('says that nothing is scored when no module was measured', () => {
    const run = makeRun([
      result('seo', [], 'not_measured', 'x'),
      result('ssl', [], 'not_measured', 'x'),
    ]);
    const html = reportHtml(model(makeSettings(), run));
    expect(html).toContain('Not scored');
    expect(cardHtml(model(makeSettings(), run))).toContain('Not scored');
  });
});

describe('speed bars', () => {
  it('puts a tick at the good limit and draws values above the target in the accent color', () => {
    const card = cardHtml(model()); // LCP 3000 ms is above the mobile good limit of 2500 ms
    const lcp = card.slice(card.indexOf('<span class="name">LCP</span>'));
    expect(lcp.slice(0, 400)).toContain('tone-bad');
    expect(lcp.slice(0, 400)).toContain('class="tick"');
    const fcp = card.slice(card.indexOf('<span class="name">FCP</span>'));
    expect(fcp.slice(0, 400)).toContain('tone-ok');
  });

  it('says that speed was not measured when there is no Lighthouse result', () => {
    const run = makeRun([result('seo')]);
    expect(cardHtml(model(makeSettings(), run))).toContain('Speed was not measured');
  });
});

describe('language and branding', () => {
  it('uses the selected language and falls back to English', () => {
    expect(reportHtml(model(makeSettings({ language: 'tr' })))).toContain('Yönetici özeti');
    expect(reportHtml(model(makeSettings({ language: 'tr' })))).toContain('lang="tr"');
    expect(reportHtml(model(makeSettings({ language: 'xx' })))).toContain('Executive summary');
  });

  it('leaves out the prepared by line when it is empty and has no brand name in the code', () => {
    const html = reportHtml(model());
    expect(html).not.toContain('Prepared by');
    expect(reportHtml(model(makeSettings({ preparedBy: 'Ada' })))).toContain('Prepared by Ada');
  });
});

describe('files', () => {
  const run = makeRun(FULL, lab('mobile', 80));
  const names = (settings: ReturnType<typeof makeSettings>): string[] =>
    planJobs(run, settings, '1', NOW, '/out').map((job) => job.file.replace('/out/', ''));

  it.each<[Partial<ReturnType<typeof makeSettings>['outputs']>, string[]]>([
    [{}, ['report.pdf', 'summary-card.png', 'summary-card.pdf']],
    [{ pdf: false }, ['summary-card.png', 'summary-card.pdf']],
    [{ card: false }, ['report.pdf']],
    [
      { social: true },
      [
        'report.pdf',
        'summary-card.png',
        'summary-card.pdf',
        'social-1.png',
        'social-2.png',
        'social-3.png',
      ],
    ],
    [{ pdf: false, card: false }, []],
  ])('plans the files for %j', (outputs, expected) => {
    expect(
      names(
        makeSettings({
          outputs: { card: true, social: false, pdf: true, fixPlan: true, ...outputs },
        }),
      ),
    ).toEqual(expected);
  });

  it('gives the card and the images their sizes', () => {
    const jobs = planJobs(
      run,
      makeSettings({ outputs: { card: true, social: true, pdf: false, fixPlan: true } }),
      '1',
      NOW,
      '/out',
    );
    const sizes = jobs.map((job) => (job.kind === 'pdf' ? '' : `${job.width}x${job.height}`));
    expect(sizes).toEqual(['1920x1080', '1920x1080', '1080x1350', '1080x1350', '1080x1350']);
  });
});

describe('writeReports', () => {
  let folder = '';
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'cwa-report-'));
  });
  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const run = makeRun(FULL, lab('mobile', 80));

  it('skips the files and says why when Chrome is missing', async () => {
    const outcome = await writeReports(run, makeSettings(), '1', NOW, folder, {
      chrome: { source: 'none' },
    });
    expect(outcome.files).toEqual([]);
    expect(outcome.notice).toContain('Chrome was not found');
  });

  it('does nothing when no output is asked for', async () => {
    const renderer = vi.fn();
    const settings = makeSettings({
      outputs: { card: false, social: false, pdf: false, fixPlan: true },
    });
    expect(await writeReports(run, settings, '1', NOW, folder, { renderer })).toEqual({
      files: [],
    });
    expect(renderer).not.toHaveBeenCalled();
  });

  it('hands the jobs to the renderer and lists the files', async () => {
    const seen: RenderJob[] = [];
    const outcome = await writeReports(run, makeSettings(), '1', NOW, folder, {
      renderer: (jobs) => {
        seen.push(...jobs);
        return Promise.resolve();
      },
    });
    expect(outcome.files).toEqual(seen.map((job) => job.file));
    expect(outcome.notice).toBeUndefined();
  });

  it('does not throw when rendering fails', async () => {
    const outcome = await writeReports(run, makeSettings(), '1', NOW, folder, {
      renderer: () => Promise.reject(new Error('Chrome crashed\nstack line')),
    });
    expect(outcome.files).toEqual([]);
    expect(outcome.notice).toBe(
      'The report, card and social images could not be written: Chrome crashed',
    );
  });
});

describe('comparison columns', () => {
  const comparison = (overrides: Partial<Comparison> = {}): Comparison => ({
    previous: { date: '2026-11-01', toolVersion: '1.2.3' },
    total: { before: 70, now: 80, delta: 10 },
    coverage: { before: 100, now: 100 },
    modules: [
      {
        module: 'seo',
        score: { before: 60, now: 75, delta: 15 },
        statusBefore: 'measured',
        statusNow: 'measured',
      },
      {
        module: 'ssl',
        score: { before: 100, now: 100, delta: 0 },
        statusBefore: 'measured',
        statusNow: 'measured',
      },
      {
        module: 'a11y',
        score: { before: 90, now: null, delta: null },
        statusBefore: 'measured',
        statusNow: 'not_measured',
      },
    ],
    resolved: [{ module: 'seo', code: 'SEO-001', severity: 'critical', count: 2 }],
    added: [{ module: 'ssl', code: 'SSL-009', severity: 'improvement', count: 1 }],
    changed: [{ module: 'seo', code: 'SEO-004', severity: 'important', count: 1, before: 4 }],
    unconfirmed: [{ module: 'a11y', code: 'A11Y-003', severity: 'important', count: 3 }],
    speed: [],
    caveats: [],
    ...overrides,
  });
  const withComparison = (value: Comparison | undefined) =>
    buildReportModel(makeRun(FULL, lab('mobile', 80, 3000)), makeSettings(), '1.2.3', NOW, value);

  it('adds nothing without a comparison', () => {
    const html = reportHtml(withComparison(undefined));
    expect(html).not.toContain('Changes since');
    expect(html).not.toContain('class="delta');
    expect(cardHtml(withComparison(undefined))).not.toContain('since');
  });

  it('shows before and change in the module table and the changes section', () => {
    const html = reportHtml(withComparison(comparison()));
    expect(html).toContain('<th class="num">Before</th><th class="num">Change</th>');
    expect(html).toContain('Changes since 2026-11-01');
    expect(html).toContain('SEO-001, Critical');
    expect(html).toContain('SSL-009, Improvement');
    expect(html).toContain('SEO-004 from 4 to 1');
    expect(html).toContain('Not confirmed, the module was not fully measured this time');
  });

  it('never shows a module that is not measured now as a drop to zero', () => {
    const html = reportHtml(withComparison(comparison()));
    const row = html.slice(html.indexOf('<strong>Accessibility</strong>'));
    expect(row.slice(0, row.indexOf('</tr>'))).toContain(
      '<td class="num">90</td><td class="num"></td>',
    );
    const resolved = html.slice(html.indexOf('>Resolved<'), html.indexOf('>New<'));
    expect(resolved).not.toContain('A11Y-003');
  });

  it('puts the change on the card and tones it by direction', () => {
    const html = cardHtml(withComparison(comparison()));
    expect(html).toContain('+10 since 2026-11-01');
    expect(html).toContain('delta delta-up">+15');
    expect(html.match(/class="delta /g)).toHaveLength(1);
  });

  it('says the total is not comparable when it has no delta', () => {
    const html = cardHtml(
      withComparison(comparison({ total: { before: 70, now: null, delta: null } })),
    );
    expect(html).toContain('Total not comparable with 2026-11-01');
  });

  it('warns when the audits may not be comparable', () => {
    const html = reportHtml(
      withComparison(
        comparison({
          caveats: [
            { code: 'engine', detail: 'x' },
            { code: 'weights', detail: 'y' },
          ],
        }),
      ),
    );
    expect(html).toContain('may not be directly comparable');
    expect(html).toContain('The speed engine differs.');
    expect(html).toContain('The module weights differ');
  });

  it('writes in Turkish with the English fallback for nothing missing', () => {
    const html = reportHtml(
      buildReportModel(
        makeRun(FULL, lab('mobile', 80, 3000)),
        makeSettings({ language: 'tr' }),
        '1.2.3',
        NOW,
        comparison(),
      ),
    );
    expect(html).toContain('2026-11-01 tarihinden bu yana değişenler');
    expect(html).toContain('Çözülenler');
  });

  it('carries the comparison into the render jobs', () => {
    const jobs = planJobs(makeRun(FULL), makeSettings(), '1.2.3', NOW, '/out', comparison());
    expect(jobs.some((job) => job.html.includes('Changes since 2026-11-01'))).toBe(true);
  });
});
