import axe from 'axe-core';
import puppeteer, { type HTTPRequest } from 'puppeteer-core';
import { launchChrome, type ChromeHandle, type LaunchOptions } from '../../engines/chrome.js';
import { handleRequest } from './request-policy.js';
import type { AxeImpact, AxePageResult, AxeRun, AxeRunner, AxeViolation } from './axe-types.js';

export const SETTLE_MS = 1000;
export const NAVIGATION_TIMEOUT_MS = 30_000;
/** How long the network must be quiet before axe runs, and the longest wait for that. */
export const NETWORK_IDLE_MS = 500;
export const NETWORK_WAIT_MS = 10_000;
const MAX_NODES_PER_RULE = 200;
const IMPACTS = new Set<string>(['minor', 'moderate', 'serious', 'critical']);

export interface AxeRunnerOptions {
  chromePath: string;
  userAgent: string;
  /** Wait between pages, in milliseconds. This is the --delay value. */
  delayMs: number;
  /** Allow private addresses. Only when the audited site is itself private. */
  allowPrivate: boolean;
  settleMs?: number;
  navigationTimeoutMs?: number;
  networkWaitMs?: number;
  /** Verbose log. Gets request decisions, failed requests and the timeout moment. */
  log?: ((message: string) => void) | undefined;
  noSandbox?: boolean;
  signal?: AbortSignal | undefined;
  launch?: (options: LaunchOptions) => Promise<ChromeHandle>;
}

/** Runs inside the page, after axe has been injected. It returns plain data only. */
const COLLECT = `(async () => {
  const results = await axe.run(document, { resultTypes: ['violations'] });
  return results.violations.map((rule) => ({
    id: rule.id,
    impact: rule.impact,
    help: rule.help,
    helpUrl: rule.helpUrl,
    selectors: rule.nodes.slice(0, ${MAX_NODES_PER_RULE}).map((node) =>
      node.target.map((part) => (Array.isArray(part) ? part.join(' >> ') : part)).join(' >> ')
    ),
  }));
})()`;

function readViolations(raw: unknown): AxeViolation[] {
  if (!Array.isArray(raw)) throw new Error('axe returned an unexpected result');
  return raw.flatMap((entry: unknown): AxeViolation[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const rule = entry as Record<string, unknown>;
    const { id, help, helpUrl, selectors, impact } = rule;
    if (
      typeof id !== 'string' ||
      typeof help !== 'string' ||
      typeof helpUrl !== 'string' ||
      !Array.isArray(selectors)
    )
      return [];
    return [
      {
        id,
        help,
        helpUrl,
        impact: typeof impact === 'string' && IMPACTS.has(impact) ? (impact as AxeImpact) : null,
        selectors: selectors.filter((selector): selector is string => typeof selector === 'string'),
      },
    ];
  });
}

function describe(error: unknown): string {
  return error instanceof Error ? (error.message.split('\n')[0] ?? 'failed') : 'failed';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Runs axe-core in the Chrome that is installed on the machine, one page after another.
 * Requests to private addresses are blocked unless the audited site is private itself.
 */
export function createAxeRunner(options: AxeRunnerOptions): AxeRunner {
  const settle = options.settleMs ?? SETTLE_MS;
  const timeout = options.navigationTimeoutMs ?? NAVIGATION_TIMEOUT_MS;
  const networkWait = options.networkWaitMs ?? NETWORK_WAIT_MS;
  const log = options.log;
  const launch = options.launch ?? launchChrome;

  return {
    async run(urls): Promise<AxeRun> {
      const chrome = await launch({
        chromePath: options.chromePath,
        signal: options.signal,
        ...(options.noSandbox !== undefined && { noSandbox: options.noSandbox }),
      });
      const pages: AxePageResult[] = [];
      try {
        const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${chrome.port}` });
        try {
          for (const url of urls) {
            if (options.signal?.aborted) break;
            if (pages.length > 0 && options.delayMs > 0) await sleep(options.delayMs);
            pages.push(await testPage(browser, url));
          }
        } finally {
          await browser.disconnect();
        }
      } finally {
        await chrome.close();
      }
      return { axeVersion: axe.version, pages };
    },
  };

  async function testPage(
    browser: Awaited<ReturnType<typeof puppeteer.connect>>,
    url: string,
  ): Promise<AxePageResult> {
    const page = await browser.newPage();
    try {
      await page.setUserAgent({ userAgent: options.userAgent });
      await page.setRequestInterception(true);
      const pending = new Set<HTTPRequest>();
      page.on('request', (request) => {
        pending.add(request);
        void handleRequest(request, { allowPrivate: options.allowPrivate, log });
      });
      page.on('requestfinished', (request) => pending.delete(request));
      page.on('requestfailed', (request) => {
        pending.delete(request);
        log?.(`a11y requestfailed ${request.failure()?.errorText ?? 'unknown'}`);
      });
      page.on('console', (message) => {
        if (message.type() === 'error')
          log?.(`a11y console error: ${message.text().slice(0, 200)}`);
      });
      try {
        // The load event waits for every resource. One resource that never answers would block
        // it for good, and the server rendered HTML is complete at DOMContentLoaded.
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
      } catch (error) {
        log?.(`a11y navigation failed for ${url}: ${describe(error)}`);
        for (const request of pending) log?.(`a11y still pending: ${new URL(request.url()).host}`);
        throw error;
      }
      // Best effort. Late scripts get a short time to settle, a hung request does not hold us.
      await page
        .waitForNetworkIdle({ idleTime: NETWORK_IDLE_MS, timeout: networkWait })
        .catch(() => {
          log?.(`a11y network not idle after ${networkWait} ms, ${pending.size} requests pending`);
        });
      await sleep(settle);
      await page.evaluate(axe.source);
      return { url, violations: readViolations(await page.evaluate(COLLECT)) };
    } catch (error) {
      return {
        url,
        violations: [],
        error: describe(error),
      };
    } finally {
      await page.close().catch(() => undefined);
    }
  }
}
