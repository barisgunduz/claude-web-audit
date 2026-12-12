import { isPrivateHost } from '../../crawler/address.js';

export type RequestDecision = 'continue' | 'abort';

/** Schemes that carry no network host. The page creates their content itself. */
const LOCAL_SCHEMES = new Set(['data:', 'blob:', 'about:']);
/** Schemes that reach a host, so the host is checked. */
const NETWORK_SCHEMES = new Set(['http:', 'https:', 'ws:', 'wss:']);

/**
 * Decides what to do with one request the page makes.
 * Anything that is not understood is aborted, so an odd URL can never slip through.
 */
export function decideRequest(rawUrl: string, allowPrivate: boolean): RequestDecision {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return 'abort';
  }
  if (LOCAL_SCHEMES.has(url.protocol)) return 'continue';
  if (!NETWORK_SCHEMES.has(url.protocol)) return 'abort';
  return !allowPrivate && isPrivateHost(url.hostname) ? 'abort' : 'continue';
}

/** The part of a Puppeteer request that the handler needs. Tests replace it with a fake. */
export interface InterceptedRequest {
  url(): string;
  isInterceptResolutionHandled(): boolean;
  continue(): Promise<void>;
  abort(errorCode: 'blockedbyclient'): Promise<void>;
}

export interface RequestHandlerOptions {
  allowPrivate: boolean;
  log?: ((message: string) => void) | undefined;
}

/** The scheme of a URL for the verbose log. The rest of the URL is not logged. */
function schemeOf(rawUrl: string): string {
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(rawUrl);
  return match?.[1]?.toLowerCase() ?? 'invalid';
}

/**
 * Answers one intercepted request exactly once. An error in the decision or in the answer
 * ends in an abort, so no request is left pending.
 */
export async function handleRequest(
  request: InterceptedRequest,
  options: RequestHandlerOptions,
): Promise<void> {
  if (request.isInterceptResolutionHandled()) return;
  let rawUrl = '';
  let decision: RequestDecision;
  try {
    rawUrl = request.url();
    decision = decideRequest(rawUrl, options.allowPrivate);
  } catch {
    decision = 'abort';
  }
  options.log?.(
    `a11y request scheme=${schemeOf(rawUrl)} ${decision === 'continue' ? 'continued' : 'aborted'}`,
  );
  try {
    if (decision === 'continue') await request.continue();
    else await request.abort('blockedbyclient');
  } catch {
    // The request was answered by someone else or the page is gone. Make one last attempt.
    if (!request.isInterceptResolutionHandled())
      await request.abort('blockedbyclient').catch(() => undefined);
  }
}
