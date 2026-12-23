import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  avatarUrl,
  DISCORD_RETURN_KEY,
  DISCORD_STATE_KEY,
  discordSignIn,
  parseDiscordCallback,
  readDiscordUser,
  returnPath,
  takeReturnPath,
} from './discord';
import type { ReturnPath } from './discord';

describe('readDiscordUser', () => {
  it('returns a stored user and clears anything unreadable', () => {
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', { removeItem });
    const stored = { id: '80351110224678912', username: 'ada' };
    expect(readDiscordUser(JSON.stringify(stored))).toEqual(stored);
    expect(readDiscordUser(null)).toBeNull();
    expect(readDiscordUser('{oops')).toBeNull();
    expect(readDiscordUser('{"id":"not-a-number","username":"x"}')).toBeNull();
    expect(removeItem).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });
});

describe('avatarUrl', () => {
  it('uses the custom avatar, or a default one derived from the id', () => {
    expect(avatarUrl({ id: '1', avatar: 'abc' }, 128)).toBe(
      'https://cdn.discordapp.com/avatars/1/abc.png?size=128',
    );
    // (80351110224678912 >> 22) % 6 === 5
    expect(avatarUrl({ id: '80351110224678912', avatar: null })).toBe(
      'https://cdn.discordapp.com/embed/avatars/5.png',
    );
  });
});

describe('parseDiscordCallback', () => {
  it('returns the token when the state matches', () => {
    expect(parseDiscordCallback('#access_token=abc&token_type=Bearer&state=s1', 's1')).toEqual({
      ok: true,
      accessToken: 'abc',
      tokenType: 'Bearer',
    });
  });

  it('rejects a token from a login this tab did not start', () => {
    expect(parseDiscordCallback('#access_token=abc&token_type=Bearer&state=evil', 's1')).toEqual({
      ok: false,
      error: 'state_mismatch',
    });
    expect(parseDiscordCallback('#access_token=abc&token_type=Bearer', null)).toMatchObject({
      ok: false,
    });
  });

  it('passes Discord errors through and catches a missing token', () => {
    expect(parseDiscordCallback('#error=access_denied&state=s1', 's1')).toEqual({
      ok: false,
      error: 'access_denied',
    });
    expect(parseDiscordCallback('#state=s1', 's1')).toEqual({ ok: false, error: 'no_token' });
  });
});

describe('discordSignIn', () => {
  function signIn(redirectUri?: string, returnTo?: ReturnPath, stored = new Map<string, string>()) {
    vi.stubGlobal('sessionStorage', {
      setItem: (k: string, v: string) => stored.set(k, v),
      removeItem: (k: string) => stored.delete(k),
    });
    const location = { origin: 'https://example.test', href: '' };
    vi.stubGlobal('window', { location });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    discordSignIn('client-123', redirectUri, returnTo);
    const url = new URL(location.href);
    return { url, params: url.searchParams, state: stored.get(DISCORD_STATE_KEY), stored };
  }

  it('keeps the return path next to the state, and drops an older one without it', () => {
    const { stored } = signIn(undefined, '/contact');
    expect(stored.get(DISCORD_RETURN_KEY)).toBe('/contact');
    // The navbar signs in without one: a login abandoned on /contact must not send it there.
    signIn(undefined, undefined, stored);
    expect(stored.has(DISCORD_RETURN_KEY)).toBe(false);
  });

  it('stores a fresh state and sends it to Discord with the identify scope only', () => {
    const { url, params, state } = signIn();
    expect(`${url.origin}${url.pathname}`).toBe('https://discord.com/api/oauth2/authorize');
    expect(state).toMatch(/^[0-9a-f-]{36}$/);
    expect(params.get('state')).toBe(state);
    expect(params.get('client_id')).toBe('client-123');
    expect(params.get('scope')).toBe('identify');
    expect(params.get('response_type')).toBe('token');
    expect(params.get('redirect_uri')).toBe('https://example.test/auth/discord/callback');
    expect(signIn().state).not.toBe(state);
  });

  it('uses the configured redirect, and the default one for an empty value', () => {
    expect(signIn('https://eadroma.dev/auth/discord/callback').params.get('redirect_uri')).toBe(
      'https://eadroma.dev/auth/discord/callback',
    );
    expect(signIn('').params.get('redirect_uri')).toBe(
      'https://example.test/auth/discord/callback',
    );
  });
});

describe('returnPath', () => {
  it('lets /contact through and sends everything else home', () => {
    expect(returnPath('/contact')).toBe('/contact');
    for (const raw of [
      null,
      '',
      '/',
      'https://evil.example',
      'https://evil.example/contact',
      '//evil.example',
      '/\\evil.example',
      '/%2F%2Fevil.example',
      '%2Fcontact',
      'javascript:alert(1)',
      '/contact?x',
      '/contact#x',
      '/contact/',
      '/contact/../admin',
      '/Contact',
      ' /contact',
      '/contact\n',
    ]) {
      expect(returnPath(raw), raw ?? 'null').toBe('/');
    }
  });
});

describe('takeReturnPath', () => {
  it('reads the path once, and goes home when storage throws', () => {
    const stored = new Map([[DISCORD_RETURN_KEY, '/contact']]);
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => stored.get(k) ?? null,
      removeItem: (k: string) => stored.delete(k),
    });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    expect(takeReturnPath()).toBe('/contact');
    expect(takeReturnPath()).toBe('/');
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
    });
    expect(takeReturnPath()).toBe('/');
  });
});
