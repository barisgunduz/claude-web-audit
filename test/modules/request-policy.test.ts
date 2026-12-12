import { describe, expect, it, vi } from 'vitest';
import {
  decideRequest,
  handleRequest,
  type InterceptedRequest,
} from '../../src/modules/a11y/request-policy.js';

interface FakeRequest extends InterceptedRequest {
  calls: { continue: number; abort: number };
  failContinueOnce(): void;
}

function fakeRequest(url: string, overrides: Partial<InterceptedRequest> = {}): FakeRequest {
  let handled = false;
  let shouldFailContinue = false;
  const calls = { continue: 0, abort: 0 };
  return {
    calls,
    failContinueOnce: () => {
      shouldFailContinue = true;
    },
    url: () => url,
    isInterceptResolutionHandled: () => handled,
    continue: () => {
      calls.continue += 1;
      if (shouldFailContinue) {
        shouldFailContinue = false;
        return Promise.reject(new Error('page closed'));
      }
      handled = true;
      return Promise.resolve();
    },
    abort: () => {
      calls.abort += 1;
      handled = true;
      return Promise.resolve();
    },
    ...overrides,
  };
}

describe('decideRequest', () => {
  it.each(['data:image/png;base64,AAAA', 'blob:https://example.com/1234', 'about:blank'])(
    'continues hostname free scheme %s',
    (url) => {
      expect(decideRequest(url, false)).toBe('continue');
    },
  );

  it.each([
    'http://localhost/',
    'http://127.0.0.1:8080/x',
    'http://10.0.0.5/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]/',
    'wss://localhost/socket',
  ])('aborts private host %s', (url) => {
    expect(decideRequest(url, false)).toBe('abort');
  });

  it('continues private hosts when the audited site is private', () => {
    expect(decideRequest('http://127.0.0.1:8080/x', true)).toBe('continue');
  });

  it('continues public http and https hosts', () => {
    expect(decideRequest('https://example.com/a.css', false)).toBe('continue');
    expect(decideRequest('http://example.com/', false)).toBe('continue');
  });

  it.each(['file:///etc/passwd', 'ftp://example.com/x', 'chrome://version', 'not a url', ''])(
    'aborts unknown scheme or invalid URL %j',
    (url) => {
      expect(decideRequest(url, true)).toBe('abort');
    },
  );
});

describe('handleRequest', () => {
  it('answers a request exactly once', async () => {
    const request = fakeRequest('https://example.com/');
    await handleRequest(request, { allowPrivate: false });
    expect(request.calls.continue).toBe(1);
    expect(request.calls.abort).toBe(0);
  });

  it('aborts a private host once', async () => {
    const request = fakeRequest('http://10.0.0.1/');
    await handleRequest(request, { allowPrivate: false });
    expect(request.calls.abort).toBe(1);
    expect(request.calls.continue).toBe(0);
  });

  it('does nothing when the request is already answered', async () => {
    const request = fakeRequest('https://example.com/', {
      isInterceptResolutionHandled: () => true,
    });
    await handleRequest(request, { allowPrivate: false });
    expect(request.calls.continue).toBe(0);
    expect(request.calls.abort).toBe(0);
  });

  it('aborts instead of leaving the request pending when reading the URL throws', async () => {
    const request = fakeRequest('', {
      url: () => {
        throw new Error('boom');
      },
    });
    await expect(handleRequest(request, { allowPrivate: false })).resolves.toBeUndefined();
    expect(request.calls.abort).toBe(1);
  });

  it('makes one last abort when continue fails, and never rejects', async () => {
    const request = fakeRequest('https://example.com/');
    request.failContinueOnce();
    await expect(handleRequest(request, { allowPrivate: false })).resolves.toBeUndefined();
    expect(request.calls.abort).toBe(1);
  });

  it('logs the scheme and the decision but not the URL', async () => {
    const log = vi.fn();
    await handleRequest(fakeRequest('data:text/plain,secret-value'), { allowPrivate: false, log });
    await handleRequest(fakeRequest('http://10.0.0.1/token=abc'), { allowPrivate: false, log });
    expect(log.mock.calls.map((call) => String(call[0]))).toEqual([
      'a11y request scheme=data continued',
      'a11y request scheme=http aborted',
    ]);
  });
});
