import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESENCE_POLL_MS, PRESENCE_TIMEOUT_MS, watchPresence } from './usePresence';

const URL = 'https://api.lanyard.rest/v1/users/94490510688792576';
let visibility: DocumentVisibilityState = 'visible';
let onVisibility: (() => void) | undefined;
const fetchMock = vi.fn<typeof fetch>();

const answer = (status: string) =>
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({ success: true, data: { discord_status: status, activities: [] } }),
    ),
  );

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('document', {
    get visibilityState() {
      return visibility;
    },
    addEventListener: (_: string, fn: () => void) => (onVisibility = fn),
    removeEventListener: () => (onVisibility = undefined),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('watchPresence', () => {
  it('fetches at once, then follows a status change within one poll', async () => {
    answer('online');
    const onStatus = vi.fn();
    const stop = watchPresence(URL, onStatus);
    await vi.advanceTimersByTimeAsync(0);
    expect(onStatus).toHaveBeenLastCalledWith('online');
    answer('idle');
    await vi.advanceTimersByTimeAsync(PRESENCE_POLL_MS);
    expect(onStatus).toHaveBeenLastCalledWith('idle');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    stop();
  });

  it('makes no request while hidden, and one as soon as visible', async () => {
    answer('online');
    visibility = 'hidden';
    const stop = watchPresence(URL, vi.fn());
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock).not.toHaveBeenCalled();
    visibility = 'visible';
    onVisibility?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
  });

  it('reports null on a 404 or a network error, silently', async () => {
    const error = vi.spyOn(console, 'error');
    const onStatus = vi.fn();
    fetchMock.mockResolvedValue(new Response('{"success":false}', { status: 404 }));
    const stop = watchPresence(URL, onStatus);
    await vi.advanceTimersByTimeAsync(0);
    expect(onStatus).toHaveBeenLastCalledWith(null);
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await vi.advanceTimersByTimeAsync(PRESENCE_POLL_MS);
    expect(onStatus).toHaveBeenCalledTimes(2);
    expect(onStatus).toHaveBeenLastCalledWith(null);
    expect(error).not.toHaveBeenCalled();
    stop();
  });

  it('never stacks requests on a slow answer, and cuts it after 8 s', async () => {
    // Answers only when its signal aborts, like a request that hangs.
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('timeout', 'TimeoutError'));
          });
        }),
    );
    // AbortSignal.timeout runs on a real timer: rebuild it on the faked setTimeout.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const timeout = new AbortController();
      setTimeout(() => {
        timeout.abort(new DOMException('timeout', 'TimeoutError'));
      }, ms);
      return timeout.signal;
    });
    const onStatus = vi.fn();
    const stop = watchPresence(URL, onStatus);
    onVisibility?.();
    await vi.advanceTimersByTimeAsync(PRESENCE_TIMEOUT_MS - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onStatus).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onStatus).toHaveBeenLastCalledWith(null);
    answer('idle');
    await vi.advanceTimersByTimeAsync(PRESENCE_POLL_MS - PRESENCE_TIMEOUT_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onStatus).toHaveBeenLastCalledWith('idle');
    stop();
  });

  it('stops polling and listening once cleaned up', async () => {
    answer('online');
    const stop = watchPresence(URL, vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(PRESENCE_POLL_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onVisibility).toBeUndefined();
  });
});
