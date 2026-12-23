import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allow, resetMemoryLimits } from './rateLimit.js';

const fetchMock = vi.fn();

beforeEach(() => {
  resetMemoryLimits();
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.test');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

// Two calls under a limit of 1: the in-memory fallback lets the first through and refuses the second.
const twoCalls = async () => [await allow('ip', 1, 600), await allow('ip', 1, 600)];

describe('allow', () => {
  it('uses the Upstash count when Redis answers', async () => {
    fetchMock.mockResolvedValue(Response.json([{ result: 6 }, { result: 0 }]));
    expect(await allow('ip', 5, 600)).toBe(false);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      signal: expect.any(AbortSignal) as unknown,
    });
  });

  it('falls back to the in-memory count when Upstash fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    expect(await twoCalls()).toEqual([true, false]);
  });

  it('treats an Upstash call past 2 s like a failure', async () => {
    // Node's AbortSignal.timeout ignores fake timers: hand out signals the test fires itself.
    // Each signal comes already fired, as if the 2 s had passed.
    const delays: number[] = [];
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      delays.push(ms);
      return AbortSignal.abort(new DOMException('timed out', 'TimeoutError'));
    });
    // Like fetch: settles only when its signal aborts.
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          const fail = () => {
            reject(new DOMException('timed out', 'TimeoutError'));
          };
          if (init.signal?.aborted) fail();
          init.signal?.addEventListener('abort', fail);
        }),
    );
    expect(await twoCalls()).toEqual([true, false]);
    expect(delays).toEqual([2000, 2000]);
  });
});
