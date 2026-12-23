// @vitest-environment happy-dom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DISCORD_RETURN_KEY,
  DISCORD_STATE_KEY,
  DISCORD_TOKEN_KEY,
  DISCORD_USER_KEY,
} from '@/lib/discord';
import DiscordAuthCallback from './DiscordAuthCallback';
import { CONTACT_DRAFT_KEY } from './contactForm';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;
let session: Map<string, string>;
let local: Map<string, string>;

const storage = (map: Map<string, string>) => ({
  getItem: (k: string) => map.get(k) ?? null,
  setItem: (k: string, v: string) => map.set(k, v),
  removeItem: (k: string) => map.delete(k),
});

const Where: React.FC = () => <p id="where">{useLocation().pathname}</p>;
const where = () => container.querySelector('#where')?.textContent;

beforeEach(() => {
  session = new Map([
    [DISCORD_STATE_KEY, 's1'],
    [CONTACT_DRAFT_KEY, '{"message":"Bonjour"}'],
  ]);
  local = new Map();
  vi.stubGlobal('sessionStorage', storage(session));
  vi.stubGlobal('localStorage', storage(local));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  window.location.hash = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});

/** Lands on the callback with `hash`, Discord's /users/@me answering `status`. */
async function land(hash: string, status = 200) {
  window.location.hash = hash;
  const fetch = vi.fn(() =>
    Promise.resolve(
      Response.json({ id: '1', username: 'ada_l', global_name: 'Ada', avatar: null }, { status }),
    ),
  );
  vi.stubGlobal('fetch', fetch);
  await act(async () => {
    root.render(
      <StrictMode>
        <MemoryRouter initialEntries={['/auth/discord/callback']}>
          <Routes>
            <Route path="/auth/discord/callback" element={<DiscordAuthCallback />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return fetch;
}

const success = '#access_token=abc&token_type=Bearer&state=s1';

describe('DiscordAuthCallback', () => {
  it('signs in and goes back to /contact, where the draft waits', async () => {
    session.set(DISCORD_RETURN_KEY, '/contact');
    const fetch = await land(success);
    expect(where()).toBe('/contact');
    // Once, even under StrictMode.
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalled();
    expect(JSON.parse(local.get(DISCORD_USER_KEY) ?? 'null')).toMatchObject({ globalName: 'Ada' });
    expect(session.get(DISCORD_TOKEN_KEY)).toBe('Bearer abc');
    expect(session.has(DISCORD_STATE_KEY)).toBe(false);
    expect(session.has(DISCORD_RETURN_KEY)).toBe(false);
    expect(session.has(CONTACT_DRAFT_KEY)).toBe(true);
  });

  it.each([
    ['refused', '#error=access_denied&state=s1', 200],
    ['a forged state', '#access_token=abc&token_type=Bearer&state=evil', 200],
    ['Discord failing', success, 401],
  ])(
    'goes back to /contact with the usual error after %s, the state spent',
    async (_, hash, status) => {
      session.set(DISCORD_RETURN_KEY, '/contact');
      await land(hash, status);
      expect(where()).toBe('/contact');
      expect(toast.error).toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
      expect(local.has(DISCORD_USER_KEY)).toBe(false);
      expect(session.has(DISCORD_STATE_KEY)).toBe(false);
      expect(session.has(DISCORD_RETURN_KEY)).toBe(false);
      expect(session.has(CONTACT_DRAFT_KEY)).toBe(true);
    },
  );

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/%2F%2Fevil.example',
    'javascript:alert(1)',
    '/contact?x',
    '/contact/../admin',
  ])('sends a return path of %s home, and drops the draft', async (path) => {
    session.set(DISCORD_RETURN_KEY, path);
    await land(success);
    expect(where()).toBe('/');
    expect(session.has(CONTACT_DRAFT_KEY)).toBe(false);
    expect(session.has(DISCORD_RETURN_KEY)).toBe(false);
  });

  it('goes home as before without a return path (the navbar), success or not', async () => {
    await land(success);
    expect(where()).toBe('/');
    expect(toast.success).toHaveBeenCalled();
    expect(session.has(CONTACT_DRAFT_KEY)).toBe(false);
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    session.set(DISCORD_STATE_KEY, 's1');
    await land('#error=access_denied&state=s1');
    expect(where()).toBe('/');
    expect(toast.error).toHaveBeenCalled();
  });
});
