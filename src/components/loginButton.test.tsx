// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { DISCORD_USER_KEY } from '@/lib/discord';
import DiscordLogin from './loginButton';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

// Recent Node versions ship their own (unusable without a file) localStorage, which hides happy-dom's.
const store = new Map<string, string>();
const memoryStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
  removeItem: (key: string) => store.delete(key),
  clear: () => {
    store.clear();
  },
};

beforeEach(async () => {
  vi.stubGlobal('localStorage', memoryStorage);
  await i18n.changeLanguage('fr');
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  store.clear();
  vi.unstubAllGlobals();
});

function mount() {
  act(() => {
    root.render(
      <MemoryRouter>
        <DiscordLogin clientId="123" />
      </MemoryRouter>,
    );
  });
  const button = container.querySelector('button');
  if (!button) throw new Error('button not found');
  return button;
}

describe('Discord login button', () => {
  it('is a quiet 44 px outline button, short label on phones', () => {
    const button = mount();
    expect(button.getAttribute('aria-label')).toBe('Se connecter avec Discord');
    expect(button.className).toMatch(/\bh-11\b/);
    expect(button.className).toMatch(/\bmin-w-11\b/);
    expect(button.className).toMatch(/\bborder\b/);
    expect(button.className).toMatch(/\bbg-transparent\b/);
    expect(button.className).not.toMatch(/\bbg-primary\b/);
    expect(button.className).toMatch(/\bhover:bg-secondary\b/);
    const labels = [...button.querySelectorAll('span')].map((s) => [s.className, s.textContent]);
    expect(labels).toEqual([
      ['sm:hidden', 'Discord'],
      ['hidden sm:inline', 'Se connecter avec Discord'],
    ]);
  });

  it('shows the signed-in visitor without any presence dot, on a 44 px target', () => {
    store.set(
      DISCORD_USER_KEY,
      JSON.stringify({
        id: '80351110224678912',
        username: 'nelly',
        globalName: null,
        avatar: null,
      }),
    );
    const button = mount();
    expect(button.getAttribute('aria-haspopup')).toBe('true');
    expect(button.className).toMatch(/\bmin-h-11\b/);
    expect(button.className).toMatch(/\bmin-w-11\b/);
    expect(container.querySelector('.bg-online')).toBeNull();
    expect(button.getAttribute('aria-label')).toBe('nelly, compte Discord');
  });

  it('names the account menu with the visible name, truncates it, and gives Logout 44 px', () => {
    store.set(
      DISCORD_USER_KEY,
      JSON.stringify({
        id: '80351110224678912',
        username: 'nelly',
        globalName: 'Nelly Bly',
        avatar: null,
      }),
    );
    const button = mount();
    expect(button.getAttribute('aria-label')).toBe('Nelly Bly @nelly, compte Discord');
    const names = [...button.querySelectorAll('span.truncate')].map((s) => s.textContent);
    expect(names).toEqual(['Nelly Bly', '@nelly']);
    expect(button.querySelector('.max-w-36')).not.toBeNull();
    const logout = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Se déconnecter',
    );
    expect(logout?.className).toMatch(/\bmin-h-11\b/);
    // text-destructive is under 4.5:1 on the light popover; the -text token passes, also on the secondary hover.
    expect(logout?.className).toMatch(/\btext-destructive-text\b/);
    expect(logout?.className).not.toMatch(/\btext-destructive(?!-)/);
    expect(logout?.className).toMatch(/\bhover:bg-secondary\b/);
  });
});
