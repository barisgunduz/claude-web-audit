import { writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { launchChrome, type ChromeHandle, type LaunchOptions } from '../engines/chrome.js';

export type RenderJob =
  | { kind: 'pdf'; file: string; html: string; footer?: string }
  | { kind: 'pdf-screen'; file: string; html: string; width: number; height: number }
  | { kind: 'png'; file: string; html: string; width: number; height: number };

export interface RenderOptions {
  chromePath: string;
  noSandbox?: boolean;
  signal?: AbortSignal | undefined;
  launch?: (options: LaunchOptions) => Promise<ChromeHandle>;
}

/** Runs the jobs one after another in one Chrome. The files are written as each job finishes. */
export type JobRenderer = (jobs: readonly RenderJob[]) => Promise<void>;

const PAGE_TIMEOUT_MS = 60_000;

async function renderOne(
  browser: Awaited<ReturnType<typeof puppeteer.connect>>,
  job: RenderJob,
): Promise<void> {
  const page = await browser.newPage();
  try {
    page.setDefaultTimeout(PAGE_TIMEOUT_MS);
    // The pages are self contained. Anything that is not a data or blank URL is refused.
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const url = request.url();
      const allowed = url.startsWith('data:') || url === 'about:blank';
      void (allowed ? request.continue() : request.abort('blockedbyclient')).catch(() => undefined);
    });
    if (job.kind !== 'pdf') {
      await page.setViewport({ width: job.width, height: job.height, deviceScaleFactor: 1 });
    }
    await page.setContent(job.html, { waitUntil: 'load' });
    await page.evaluate('document.fonts.ready.then(() => true)');
    if (job.kind === 'png') {
      const image = await page.screenshot({
        type: 'png',
        clip: { x: 0, y: 0, width: job.width, height: job.height },
      });
      await writeFile(job.file, image);
    } else if (job.kind === 'pdf-screen') {
      const pdf = await page.pdf({
        width: `${job.width}px`,
        height: `${job.height}px`,
        printBackground: true,
        pageRanges: '1',
        preferCSSPageSize: true,
      });
      await writeFile(job.file, pdf);
    } else {
      const pdf = await page.pdf({
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: job.footer !== undefined,
        headerTemplate: '<span></span>',
        footerTemplate: job.footer ?? '<span></span>',
      });
      await writeFile(job.file, pdf);
    }
  } finally {
    await page.close().catch(() => undefined);
  }
}

export function createChromeRenderer(options: RenderOptions): JobRenderer {
  const launch = options.launch ?? launchChrome;
  return async (jobs) => {
    const chrome = await launch({
      chromePath: options.chromePath,
      signal: options.signal,
      ...(options.noSandbox !== undefined && { noSandbox: options.noSandbox }),
    });
    try {
      const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}` });
      try {
        for (const job of jobs) await renderOne(browser, job);
      } finally {
        await browser.disconnect();
      }
    } finally {
      await chrome.close();
    }
  };
}
