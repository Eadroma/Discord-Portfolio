import { useEffect, useState } from 'react';
import { parsePresence, presenceUrl, type DiscordStatus } from '@/lib/presence';

export const PRESENCE_POLL_MS = 10_000;
/** Under the poll period, so a slow answer never overlaps the next poll. */
export const PRESENCE_TIMEOUT_MS = 8_000;

/**
 * Polls `url` every 10 s while the tab is visible, and once as soon as it becomes visible again.
 * One request at a time, cut after 8 s, so an old answer never replaces a newer one.
 * Any failure reports null, silently. Returns the cleanup.
 */
export function watchPresence(url: string, onStatus: (status: DiscordStatus | null) => void) {
  const controller = new AbortController();
  let inFlight = false;
  const poll = async () => {
    if (inFlight || document.visibilityState !== 'visible') return;
    inFlight = true;
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(PRESENCE_TIMEOUT_MS)]);
      const response = await fetch(url, { signal });
      const status = response.ok ? parsePresence(await response.json()) : null;
      if (!controller.signal.aborted) onStatus(status);
    } catch {
      if (!controller.signal.aborted) onStatus(null);
    } finally {
      inFlight = false;
    }
  };
  const onVisibility = () => {
    void poll();
  };
  void poll();
  const timer = setInterval(onVisibility, PRESENCE_POLL_MS);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    controller.abort();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** Owner's live Discord status (Lanyard), from VITE_ADMIN_DISCORD_ID. Null while unknown or unavailable. */
const usePresence = (): DiscordStatus | null => {
  const [status, setStatus] = useState<DiscordStatus | null>(null);
  useEffect(() => {
    const url = presenceUrl(import.meta.env.VITE_ADMIN_DISCORD_ID);
    return url ? watchPresence(url, setStatus) : undefined;
  }, []);
  return status;
};

export default usePresence;
