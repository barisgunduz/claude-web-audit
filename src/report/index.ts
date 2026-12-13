import type { Comparison } from '../compare/types.js';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { AuditDeps } from '../audit/deps.js';
import type { AuditRun } from '../audit/run.js';
import type { Settings } from '../config/types.js';
import { findChrome } from '../engines/chrome.js';
import { cardHtml } from './card.js';
import { buildReportModel } from './model.js';
import { reportFooter, reportHtml } from './report.js';
import { createChromeRenderer, type JobRenderer, type RenderJob } from './render.js';
import { socialHtml } from './social.js';

export { buildReportModel } from './model.js';
export type { JobRenderer, RenderJob } from './render.js';

const CARD_SIZE = { width: 1920, height: 1080 } as const;
const SOCIAL_SIZE = { width: 1080, height: 1350 } as const;

export interface ReportResult {
  /** The files that were written. */
  files: string[];
  /** Why files were skipped, when they were. The audit itself never fails because of this. */
  notice?: string;
}

/** The files that the settings ask for, with the page that makes each one. */
export function planJobs(
  run: AuditRun,
  settings: Settings,
  version: string,
  date: Date,
  folder: string,
  comparison?: Comparison,
): RenderJob[] {
  const { outputs } = settings;
  if (!outputs.pdf && !outputs.card && !outputs.social) return [];
  const model = buildReportModel(run, settings, version, date, comparison);
  const jobs: RenderJob[] = [];
  if (outputs.pdf) {
    jobs.push({
      kind: 'pdf',
      file: join(folder, 'report.pdf'),
      html: reportHtml(model),
      footer: reportFooter(model),
    });
  }
  if (outputs.card) {
    const html = cardHtml(model);
    jobs.push({ kind: 'png', file: join(folder, 'summary-card.png'), html, ...CARD_SIZE });
    jobs.push({ kind: 'pdf-screen', file: join(folder, 'summary-card.pdf'), html, ...CARD_SIZE });
  }
  if (outputs.social) {
    socialHtml(model).forEach((html, index) => {
      jobs.push({
        kind: 'png',
        file: join(folder, `social-${index + 1}.png`),
        html,
        ...SOCIAL_SIZE,
      });
    });
  }
  return jobs;
}

/**
 * Writes report.pdf, summary-card.png, summary-card.pdf and the social images that the settings ask for.
 * Without Chrome, or when rendering fails, the files are skipped and the reason is returned.
 */
export async function writeReports(
  run: AuditRun,
  settings: Settings,
  version: string,
  date: Date,
  folder: string,
  deps: Pick<AuditDeps, 'chrome' | 'env' | 'signal' | 'renderer'> & { comparison?: Comparison },
): Promise<ReportResult> {
  const jobs = planJobs(run, settings, version, date, folder, deps.comparison);
  if (jobs.length === 0) return { files: [] };
  let render: JobRenderer | undefined = deps.renderer;
  if (!render) {
    const lookup =
      deps.chrome ??
      (await findChrome({ chromePath: settings.chromePath, env: deps.env ?? process.env }));
    if (!lookup.path) {
      return {
        files: [],
        notice: `The report, card and social images were not written because Chrome was not found. ${lookup.problem ?? 'Run "cwa doctor" to see what is missing.'}`,
      };
    }
    render = createChromeRenderer({ chromePath: lookup.path, signal: deps.signal });
  }
  try {
    await mkdir(folder, { recursive: true });
    await render(jobs);
    return { files: jobs.map((job) => job.file) };
  } catch (error) {
    const reason =
      error instanceof Error ? (error.message.split('\n')[0] ?? 'unknown error') : 'unknown error';
    return {
      files: [],
      notice: `The report, card and social images could not be written: ${reason}`,
    };
  }
}
