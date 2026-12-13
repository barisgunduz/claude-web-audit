import { access, constants, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Settings } from '../config/types.js';
import { createTranslator } from '../i18n/index.js';
import { renderFinding } from '../i18n/messages.js';
import { InputError } from '../crawler/url.js';
import type { CrawlResult } from '../model/crawl.js';
import type { Finding, ModuleResult } from '../model/finding.js';
import { countBySeverity } from '../scoring/module-score.js';
import { sortFindings } from '../scoring/index.js';
import type { ModuleScore } from '../scoring/types.js';
import { buildFixTasks } from '../fixplan/build.js';
import { cleanValue } from '../fixplan/sanitize.js';
import { describeMethod } from '../engines/measure.js';
import type { Comparison } from '../compare/types.js';
import { describeChange } from '../compare/format.js';
import type { AuditRun } from './run.js';

export const SCHEMA_VERSION = '1';

/** The crawl without page bodies, headers and cookies. */
export function summarizeCrawl(crawl: CrawlResult): Record<string, unknown> {
  return {
    inputDomain: crawl.inputDomain,
    startUrl: crawl.startUrl,
    userAgent: crawl.userAgent,
    startedAt: crawl.startedAt,
    durationMs: crawl.durationMs,
    host: crawl.host,
    robots: {
      url: crawl.robots.url,
      status: crawl.robots.status,
      found: crawl.robots.found,
      groups: crawl.robots.parsed.groups.length,
      sitemaps: crawl.robots.parsed.sitemaps,
      issues: crawl.robots.parsed.issues,
    },
    sitemaps: { files: crawl.sitemaps.files, urlCount: crawl.sitemaps.urls.length },
    tls: crawl.tls ?? null,
    pages: crawl.pages.map((page) => ({
      url: page.url,
      finalUrl: page.finalUrl,
      status: page.status,
      redirects: page.redirectChain.length,
      contentType: page.contentType,
      timingMs: page.timingMs,
      clickDepth: page.clickDepth ?? null,
      inboundLinks: page.inbound.length,
      ...(page.error !== undefined && { error: page.error }),
    })),
    blockedByRobots: crawl.blockedByRobots,
    externalLinks: crawl.externalLinks,
    probes: {
      notFound: {
        url: crawl.notFoundProbe.url,
        status: crawl.notFoundProbe.status,
        redirects: crawl.notFoundProbe.chain.length,
      },
      llmsTxt: {
        url: crawl.llmsProbe.url,
        status: crawl.llmsProbe.status,
        contentType: crawl.llmsProbe.contentType,
      },
    },
    limits: crawl.limits,
    errors: crawl.errors,
  };
}

function describeModule(
  result: ModuleResult,
  message: (finding: Finding) => string,
): Record<string, unknown> {
  return {
    ...result,
    findings: result.findings.map((finding) => ({ ...finding, message: message(finding) })),
  };
}

/** How the numbers were measured. The report prints this later. */
function buildMethod(run: AuditRun): Record<string, unknown> {
  const a11y = run.modules.find((result) => result.module === 'a11y');
  return {
    speed: run.lab
      ? {
          status: run.lab.status,
          reason: run.lab.reason ?? null,
          statement: describeMethod(run.lab.method),
          ...run.lab.method,
        }
      : null,
    axeVersion: a11y?.facts.axeVersion ?? null,
  };
}

export function buildAuditJson(
  run: AuditRun,
  settings: Settings,
  version: string,
  comparison?: Comparison,
): Record<string, unknown> {
  const translate = createTranslator('en');
  const message = (finding: Finding): string => renderFinding(finding, translate);
  return {
    schemaVersion: SCHEMA_VERSION,
    tool: { name: 'claude-web-audit', version },
    domain: run.crawl.host.canonicalHost,
    settings: {
      domain: settings.domain,
      pages: settings.pages,
      delay: settings.delay,
      concurrency: settings.concurrency,
      modules: settings.modules,
      engine: settings.engine,
      strategy: settings.strategy,
      runs: settings.runs,
      speedPages: settings.speedPages,
      a11yPages: settings.a11yPages,
      thinContentWords: settings.thinContentWords,
      language: settings.language,
      preparedBy: settings.preparedBy,
      dkimSelectors: settings.dkimSelectors,
      outputs: settings.outputs,
    },
    method: buildMethod(run),
    crawl: summarizeCrawl(run.crawl),
    scores: run.scores,
    modules: run.modules.map((result) => describeModule(result, message)),
    fixTasks: buildFixTasks(run.modules, run.scores.weights).map((task) => ({
      id: task.id,
      code: task.code,
      module: task.module,
      priority: task.priority,
    })),
    ...(comparison && { comparison }),
  };
}

/** A folder name made only of safe characters. */
export function safeFolderName(host: string): string {
  return host.toLowerCase().replace(/[^a-z0-9.-]/g, '_');
}

/**
 * Makes sure the output folder exists and can be written, before the crawl starts, so that a
 * folder that cannot be used does not cost the minutes of a whole audit.
 */
export async function ensureOutputFolder(out: string, cwd: string): Promise<void> {
  const folder = resolve(cwd, out);
  try {
    await mkdir(folder, { recursive: true });
    await access(folder, constants.W_OK);
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
    throw new InputError(
      `The output folder "${out}" cannot be written (${code}). Choose another folder with --out.`,
      { cause: error },
    );
  }
}

/** A short note for the summary when the crawl did not see the whole site. */
function crawlNote(run: AuditRun): string {
  if (run.crawl.limits.stopped) return ' (stopped before it finished)';
  return run.crawl.limits.pagesCapReached ? ' (page limit reached)' : '';
}

/** The folder of one audit: out/domain/date. */
export function auditFolder(run: AuditRun, settings: Settings, cwd: string, date: Date): string {
  return join(
    resolve(cwd, settings.out),
    safeFolderName(run.crawl.host.canonicalHost),
    date.toISOString().slice(0, 10),
  );
}

export async function writeAuditJson(
  run: AuditRun,
  settings: Settings,
  version: string,
  cwd: string,
  date: Date,
  comparison?: Comparison,
): Promise<string> {
  const folder = auditFolder(run, settings, cwd, date);
  await mkdir(folder, { recursive: true });
  const file = join(folder, 'audit.json');
  await writeFile(
    file,
    `${JSON.stringify(buildAuditJson(run, settings, version, comparison), null, 2)}\n`,
    'utf8',
  );
  return file;
}

function engineLine(run: AuditRun): string[] {
  const method = run.lab?.method;
  if (!method || method.enginesUsed.length === 0) return [];
  const versions = method.lighthouseVersions.join(', ');
  const fallback =
    method.fallbacks > 0 ? `, ${method.fallbacks} fell back from PSI to local Lighthouse` : '';
  return [
    `Speed engine: ${method.enginesUsed.join(' and ')} (Lighthouse ${versions}), ${method.runsPerPage} run(s), median${fallback}`,
  ];
}

/** One word for a module in the summary. A module that is not fully measured never reads as clean. */
function describeScore(entry: ModuleScore): string {
  if (entry.score === null) return `${entry.module} not measured`;
  return `${entry.module} ${entry.score}${entry.partial ? ' (partial)' : ''}`;
}

/** Terminal summary, at most 10 lines. */
export function buildSummary(
  run: AuditRun,
  files: readonly string[],
  comparison?: Comparison,
): string[] {
  const translate = createTranslator('en');
  const { scores } = run;
  const all = sortFindings(
    run.modules.flatMap((result) => result.findings),
    scores.weights,
  );
  const counts = countBySeverity(all);
  const seconds = (run.crawl.durationMs / 1000).toFixed(1);
  const total =
    scores.total === null ? 'not scored' : `${scores.total} of 100, coverage ${scores.coverage}%`;
  const change = comparison
    ? ` (${describeChange(comparison.total)} since ${comparison.previous.date})`
    : '';

  return [
    `Audit of ${run.crawl.host.canonicalHost}: ${run.crawl.pages.length} pages crawled in ${seconds}s${crawlNote(run)}`,
    `Total score: ${total}${change}. Findings: ${counts.critical} critical, ${counts.important} important, ${counts.improvement} improvement`,
    `Modules: ${scores.modules.map(describeScore).join(', ')}`,
    ...engineLine(run),
    ...all
      .slice(0, 5)
      .map(
        (finding) =>
          `  ${finding.code} ${finding.severity}: ${cleanValue(renderFinding(finding, translate))}`,
      ),
    `Output: ${files.join(', ')}`,
  ];
}
