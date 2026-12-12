import { describe, expect, it } from 'vitest';
import {
  checkExternalLinks,
  classifyExternalLink,
  type LinkVerdict,
} from '../../src/crawler/external.js';
import {
  HttpClient,
  BLOCKED_MESSAGE,
  type FetchFunction,
  type FetchResponse,
} from '../../src/crawler/http.js';

type Step = number | { error: string };
type Script = (method: string, call: number) => Step;

function response(status: number): FetchResponse {
  return {
    status,
    headers: {
      forEach: () => undefined,
      getSetCookie: () => [],
    },
    body: null,
  };
}

function failure(code: string): Error {
  return new Error('fetch failed', { cause: Object.assign(new Error(code), { code }) });
}

/** Runs the link check with fake responses. `script` decides each request from its method and number. */
async function check(
  script: Script,
): Promise<{ verdict: LinkVerdict; methods: string[]; pauses: number[]; status: number }> {
  const methods: string[] = [];
  const pauses: number[] = [];
  const fetchImpl: FetchFunction = (_url, init) => {
    methods.push(init.method);
    const step = script(init.method, methods.length);
    if (typeof step === 'number') return Promise.resolve(response(step));
    return Promise.reject(failure(step.error));
  };
  const http = new HttpClient({
    userAgent: 'test',
    timeoutMs: 1000,
    maxBodyBytes: 1000,
    delayMs: 0,
    fetchImpl,
    sleep: (ms) => {
      pauses.push(ms);
      return Promise.resolve();
    },
  });
  const url = 'https://external.example.net/';
  const [record] = await checkExternalLinks(
    http,
    new Map([[url, ['https://site.test/']]]),
    1,
    () => false,
    {
      retryDelayMs: 7,
      retryTimeoutMs: 500,
    },
  );
  if (!record) throw new Error('no record');
  return {
    verdict: classifyExternalLink(record),
    methods,
    pauses: pauses.filter((ms) => ms === 7),
    status: record.status,
  };
}

describe('external link classification', () => {
  it('accepts a 200', async () => {
    expect((await check(() => 200)).verdict).toEqual({ kind: 'ok' });
  });

  it.each([404, 410])('calls %i broken', async (status) => {
    const { verdict, pauses } = await check(() => status);
    expect(verdict).toEqual({ kind: 'broken', reason: String(status) });
    expect(pauses).toEqual([]);
  });

  it('calls a 5xx broken only after one retry', async () => {
    const { verdict, methods, pauses } = await check(() => 500);
    expect(verdict).toEqual({ kind: 'broken', reason: '500' });
    expect(methods).toEqual(['HEAD', 'GET', 'GET']);
    expect(pauses).toEqual([7]);
  });

  it('accepts a 5xx that the retry fixes', async () => {
    const { verdict } = await check((method, call) => (call <= 2 ? 503 : 200 + 0 * method.length));
    expect(verdict).toEqual({ kind: 'ok' });
  });

  it('repeats a HEAD that fails with 500 as GET', async () => {
    const { verdict, methods, pauses } = await check((method) => (method === 'HEAD' ? 500 : 200));
    expect(verdict).toEqual({ kind: 'ok' });
    expect(methods).toEqual(['HEAD', 'GET']);
    expect(pauses).toEqual([]);
  });

  it('calls a DNS name that is not found broken, without a retry', async () => {
    const { verdict, pauses } = await check(() => ({ error: 'ENOTFOUND' }));
    expect(verdict).toEqual({ kind: 'broken', reason: 'DNS name not found' });
    expect(pauses).toEqual([]);
  });

  it.each([401, 403, 429, 999])('calls %i unverifiable', async (status) => {
    const { verdict } = await check(() => status);
    expect(verdict.kind).toBe('unverifiable');
    expect(verdict).toMatchObject({ reason: expect.stringContaining(String(status)) as string });
  });

  it('calls a connection reset unverifiable after one retry', async () => {
    const { verdict, pauses } = await check(() => ({ error: 'ECONNRESET' }));
    expect(verdict).toEqual({ kind: 'unverifiable', reason: 'no response (ECONNRESET)' });
    expect(pauses).toEqual([7]);
  });

  it('calls a TLS failure unverifiable', async () => {
    const { verdict } = await check(() => ({ error: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }));
    expect(verdict).toMatchObject({ kind: 'unverifiable' });
    expect(verdict).toMatchObject({ reason: expect.stringContaining('TLS certificate') as string });
  });

  it('accepts a link whose retry gets an answer', async () => {
    const { verdict } = await check((_method, call) => (call <= 4 ? { error: 'ECONNRESET' } : 200));
    expect(verdict).toEqual({ kind: 'ok' });
  });
});

describe('classifyExternalLink', () => {
  it('calls a timeout unverifiable', () => {
    expect(classifyExternalLink({ status: 0, error: 'Timed out' })).toEqual({
      kind: 'unverifiable',
      reason: 'timed out',
    });
  });

  it('calls no response without a reason unverifiable', () => {
    expect(classifyExternalLink({ status: 0 })).toEqual({
      kind: 'unverifiable',
      reason: 'no response',
    });
  });

  it('skips a link that was refused because of a private address', () => {
    expect(classifyExternalLink({ status: 0, error: BLOCKED_MESSAGE })).toEqual({
      kind: 'skipped',
    });
  });

  it('accepts redirect statuses', () => {
    expect(classifyExternalLink({ status: 301 })).toEqual({ kind: 'ok' });
  });
});
