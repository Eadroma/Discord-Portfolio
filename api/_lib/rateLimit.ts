// Fixed-window rate limit per key (here: per visitor IP).
//
// With Upstash Redis configured (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, free tier, one click from
// the Vercel Marketplace) every function instance shares the count. Without it each instance counts alone.
// shortcut: the in-memory fallback only slows a spammer who keeps hitting one warm instance; set up Upstash
// before relying on it.

const memory = new Map<string, { count: number; resetAt: number }>();

function allowInMemory(key: string, limit: number, windowMs: number, now: number): boolean {
  // Drop finished windows now and then, so the map can't grow with every IP ever seen.
  if (memory.size > 1000) {
    for (const [k, entry] of memory) if (entry.resetAt <= now) memory.delete(k);
  }
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

/** True while `key` has made at most `limit` calls in the current window. */
export async function allow(
  key: string,
  limit: number,
  windowSeconds: number,
  now = Date.now(),
): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    try {
      // INCR counts the call; EXPIRE NX starts the window on the first call only.
      const response = await fetch(`${url}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([
          ['INCR', `ratelimit:${key}`],
          ['EXPIRE', `ratelimit:${key}`, windowSeconds, 'NX'],
        ]),
        // A slow Redis must not eat the function's time: past 2 s it counts as unreachable.
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        // An empty answer is possible, hence `| undefined`.
        const [incr] = (await response.json()) as ({ result?: unknown } | undefined)[];
        if (typeof incr?.result === 'number') return incr.result <= limit;
      }
    } catch {
      // Redis unreachable or too slow: fall back to this instance's count rather than refusing everyone.
    }
  }
  return allowInMemory(key, limit, windowSeconds * 1000, now);
}

/** The visitor's IP as Vercel reports it. */
export const clientIp = (request: Request) =>
  request.headers.get('x-real-ip') ??
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
  'unknown';

/** Test helper: forget every in-memory count. */
export const resetMemoryLimits = () => memory.clear();
