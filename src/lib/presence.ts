/** Discord status from Lanyard. Nothing else from the response is read or kept: never an activity. */
export type DiscordStatus = 'online' | 'idle' | 'dnd' | 'offline';

const STATUSES: readonly string[] = ['online', 'idle', 'dnd', 'offline'];

/** Lanyard REST url for a Discord id, or null when the id is not a snowflake (then no request is made). */
export function presenceUrl(id: string | undefined): string | null {
  return id && /^\d{17,20}$/.test(id) ? `https://api.lanyard.rest/v1/users/${id}` : null;
}

/**
 * Reads only `data.discord_status` of a Lanyard response. A failed or unreadable response gives null
 * (no indicator); an unknown status gives 'offline'.
 */
export function parsePresence(json: unknown): DiscordStatus | null {
  if (typeof json !== 'object' || json === null) return null;
  const { success, data } = json as { success?: unknown; data?: unknown };
  if (success !== true || typeof data !== 'object' || data === null) return null;
  const status = (data as { discord_status?: unknown }).discord_status;
  return typeof status === 'string' && STATUSES.includes(status)
    ? (status as DiscordStatus)
    : 'offline';
}
