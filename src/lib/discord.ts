import type { DiscordUser } from '@/types/user';

export const DISCORD_STATE_KEY = 'discordOAuthState';
/** sessionStorage: where the callback sends the visitor back, checked against RETURN_PATHS. */
export const DISCORD_RETURN_KEY = 'discordOAuthReturn';
export const DISCORD_USER_KEY = 'discordUser';
/**
 * sessionStorage: "Bearer <token>", scope `identify` only. Sent with a contact message so the server
 * can ask Discord who wrote it; lives as long as the tab.
 */
export const DISCORD_TOKEN_KEY = 'discordToken';

// localStorage is user-editable: anything unreadable counts as logged out and is cleared.
export function readDiscordUser(raw = localStorage.getItem(DISCORD_USER_KEY)): DiscordUser | null {
  if (!raw) return null;
  try {
    const user = JSON.parse(raw) as Partial<DiscordUser> | null;
    if (/^\d+$/.test(String(user?.id)) && typeof user?.username === 'string') {
      return user as DiscordUser;
    }
  } catch {
    // fall through
  }
  localStorage.removeItem(DISCORD_USER_KEY);
  return null;
}

// Users without a custom avatar get one of Discord's default ones, picked from their id.
export function avatarUrl(user: Pick<DiscordUser, 'id' | 'avatar'>, size = 64): string {
  if (user.avatar)
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=${size}`;
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`;
}

/** The only pages a login can come back to; anything else goes home. */
const RETURN_PATHS = ['/contact'] as const;
export type ReturnPath = (typeof RETURN_PATHS)[number] | '/';

/**
 * Exact match against the allowlist: no prefix, query, encoding or other origin gets through,
 * so the value can go to navigate() as is.
 */
export function returnPath(raw: string | null): ReturnPath {
  return RETURN_PATHS.find((path) => path === raw) ?? '/';
}

/**
 * Reads where the login started and removes it, so it is used once. Unreadable storage means home.
 */
export function takeReturnPath(): ReturnPath {
  try {
    const raw = sessionStorage.getItem(DISCORD_RETURN_KEY);
    sessionStorage.removeItem(DISCORD_RETURN_KEY);
    return returnPath(raw);
  } catch {
    return '/';
  }
}

/**
 * Starts the visitor's implicit-grant login: `identify` scope only, and a fresh `state` kept in
 * sessionStorage, so the callback rejects any token whose state doesn't match (other sites can't
 * log a visitor in). `redirectUri` defaults to this origin's /auth/discord/callback. `returnTo`:
 * the page the callback goes back to (home without it, or if it is not on the allowlist).
 */
export function discordSignIn(clientId: string, redirectUri?: string, returnTo?: ReturnPath): void {
  const state = crypto.randomUUID();
  sessionStorage.setItem(DISCORD_STATE_KEY, state);
  // Without one, an older login's return path (started on /contact, never finished) must not apply.
  if (returnTo) sessionStorage.setItem(DISCORD_RETURN_KEY, returnTo);
  else sessionStorage.removeItem(DISCORD_RETURN_KEY);
  const params = new URLSearchParams({
    response_type: 'token',
    client_id: clientId,
    scope: 'identify',
    // `||`: an empty VITE_DISCORD_REDIRECT_URI= line in .env counts as unset.
    redirect_uri: redirectUri || `${window.location.origin}/auth/discord/callback`,
    state,
  });
  window.location.href = `https://discord.com/api/oauth2/authorize?${params.toString()}`;
}

export type DiscordCallback =
  { ok: true; tokenType: string; accessToken: string } | { ok: false; error: string };

// Reads the implicit-grant redirect hash and checks it answers the login this tab started.
export function parseDiscordCallback(hash: string, expectedState: string | null): DiscordCallback {
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  const error = fragment.get('error');
  if (error) return { ok: false, error };
  if (!expectedState || fragment.get('state') !== expectedState) {
    return { ok: false, error: 'state_mismatch' };
  }
  const accessToken = fragment.get('access_token');
  const tokenType = fragment.get('token_type');
  if (!accessToken || !tokenType) return { ok: false, error: 'no_token' };
  return { ok: true, accessToken, tokenType };
}
