import type { ExternalLinkRecord, FetchTrace, PageRecord } from '../model/crawl.js';
import { BLOCKED_MESSAGE, type HttpClient } from './http.js';
import { runPool } from './pool.js';
import { traceUrl } from './trace.js';

export const EXTERNAL_LINK_CAP = 200;
const HEAD_REJECTED = new Set([400, 403, 404, 405, 501]);
/** Statuses that sites return to automated clients while the link works for people. */
const BOT_STATUSES = new Set([401, 403, 429, 999]);
/** The error text that the HTTP client gives to a request that the user stopped. */
const STOPPED_MESSAGE = 'Stopped';
/** Name not found. The only no-response case that proves a link is dead. */
const DNS_NOT_FOUND = 'ENOTFOUND';
const TLS_ERROR =
  /^(UNABLE_TO_|CERT_|DEPTH_ZERO|SELF_SIGNED|ERR_TLS|ERR_SSL|HOSTNAME_MISMATCH|ERR_CERT)/;

export const RETRY_DELAY_MS = 2000;
export const RETRY_TIMEOUT_MS = 30_000;

export interface ExternalCheckOptions {
  /** Pause before the one retry of an unreachable link. */
  retryDelayMs?: number;
  /** Timeout of the retry. It is longer than the normal one. */
  retryTimeoutMs?: number;
}

export type LinkVerdict =
  { kind: 'ok' | 'skipped' } | { kind: 'broken' | 'unverifiable'; reason: string };

/**
 * Sorts a checked link into ok, broken or unverifiable.
 * Only a clear answer (404, 410, other 4xx, 5xx after the retry, DNS name not found) is broken.
 * A bot block or a failure to get any response says nothing about the link, so it is unverifiable.
 */
export function classifyExternalLink(
  link: Pick<ExternalLinkRecord, 'status' | 'error'>,
): LinkVerdict {
  const { status, error } = link;
  if (error === BLOCKED_MESSAGE) return { kind: 'skipped' };
  if (status === 0) {
    if (error === DNS_NOT_FOUND) return { kind: 'broken', reason: 'DNS name not found' };
    if (error === undefined || error === 'Timed out') {
      return { kind: 'unverifiable', reason: error === undefined ? 'no response' : 'timed out' };
    }
    if (TLS_ERROR.test(error)) {
      return { kind: 'unverifiable', reason: `TLS certificate could not be verified (${error})` };
    }
    return { kind: 'unverifiable', reason: `no response (${error})` };
  }
  if (BOT_STATUSES.has(status)) {
    return {
      kind: 'unverifiable',
      reason: `HTTP ${status}, usually a block for automated clients`,
    };
  }
  if (status >= 400) return { kind: 'broken', reason: String(status) };
  return { kind: 'ok' };
}

/** Worth one more try: no response at all (not a proven dead name) or a server error. */
function shouldRetry(trace: FetchTrace): boolean {
  if (trace.status >= 500) return true;
  return (
    trace.status === 0 &&
    trace.error !== BLOCKED_MESSAGE &&
    trace.error !== STOPPED_MESSAGE &&
    trace.error !== DNS_NOT_FOUND
  );
}

export interface ExternalCollection {
  urls: Map<string, string[]>;
  capReached: boolean;
}

/** Unique external URLs in the order they were found, with the pages that link to them. */
export function collectExternalLinks(
  pages: readonly PageRecord[],
  cap: number,
): ExternalCollection {
  const urls = new Map<string, string[]>();
  let capReached = false;
  for (const page of pages) {
    for (const link of page.links) {
      if (link.internal || link.url === undefined) continue;
      const sources = urls.get(link.url);
      if (sources) {
        if (!sources.includes(page.url) && sources.length < 5) sources.push(page.url);
      } else if (urls.size < cap) {
        urls.set(link.url, [page.url]);
      } else {
        capReached = true;
      }
    }
  }
  return { urls, capReached };
}

/**
 * Checks status codes only. HEAD first, GET when HEAD is rejected, fails or returns a 5xx.
 * An unreachable link or a 5xx is tried once more after a pause, with a longer timeout.
 */
export async function checkExternalLinks(
  http: HttpClient,
  urls: ReadonlyMap<string, string[]>,
  concurrency: number,
  shouldStop: () => boolean,
  options: ExternalCheckOptions = {},
): Promise<ExternalLinkRecord[]> {
  const retryDelay = options.retryDelayMs ?? RETRY_DELAY_MS;
  const retryTimeout = options.retryTimeoutMs ?? RETRY_TIMEOUT_MS;
  const records: ExternalLinkRecord[] = [];
  await runPool(
    [...urls.entries()],
    concurrency,
    async ([url, sources]) => {
      let { trace } = await traceUrl(http, url, { method: 'HEAD', maxHops: 5 });
      if (trace.status === 0 || trace.status >= 500 || HEAD_REJECTED.has(trace.status)) {
        ({ trace } = await traceUrl(http, url, { method: 'GET', body: 'none', maxHops: 5 }));
      }
      if (shouldRetry(trace) && !shouldStop()) {
        await http.pause(retryDelay);
        ({ trace } = await traceUrl(http, url, {
          method: 'GET',
          body: 'none',
          maxHops: 5,
          timeoutMs: retryTimeout,
        }));
      }
      records.push({
        url,
        status: trace.status,
        finalUrl: trace.finalUrl,
        sources,
        ...(trace.error !== undefined && { error: trace.error }),
      });
    },
    shouldStop,
  );
  const order = [...urls.keys()];
  return records.sort((a, b) => order.indexOf(a.url) - order.indexOf(b.url));
}
