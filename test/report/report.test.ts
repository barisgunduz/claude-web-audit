import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditRun } from '../../src/audit/run.js';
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
