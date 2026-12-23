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

  describe('account menu', () => {
    function mountSignedIn() {
      store.set(
        DISCORD_USER_KEY,
        JSON.stringify({ id: '1', username: 'nelly', globalName: null, avatar: null }),
      );
      const button = mount();
      const logout = [...container.querySelectorAll('button')].find(
        (b) => b.textContent === 'Se déconnecter',
      );
      const menu = logout?.parentElement;
      if (!logout || !menu) throw new Error('menu not found');
      return { button, logout, menu };
    }

    // Shown or hidden by menuOpen alone: no hover/focus-within class may override it.
    function expectOpen(button: HTMLButtonElement, menu: HTMLElement, open: boolean) {
      expect(button.getAttribute('aria-expanded')).toBe(String(open));
      expect(menu.classList.contains(open ? 'visible' : 'invisible')).toBe(true);
      expect(menu.classList.contains(open ? 'invisible' : 'visible')).toBe(false);
      expect(menu.className).not.toMatch(/group-(hover|focus-within):/);
    }

    function press(target: HTMLElement, key: string) {
      act(() => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      });
    }

    it('starts closed and opens on click', () => {
      const { button, menu } = mountSignedIn();
      expectOpen(button, menu, false);
      act(() => {
        button.click();
      });
      expectOpen(button, menu, true);
    });

    it('closes on Escape from the button, and the button keeps focus', () => {
      const { button, menu } = mountSignedIn();
      act(() => {
        button.focus();
        button.click();
      });
      press(button, 'Escape');
      expectOpen(button, menu, false);
      expect(document.activeElement).toBe(button);
    });

    it('closes on Escape from inside the menu and returns focus to the button', () => {
      const { button, logout, menu } = mountSignedIn();
      act(() => {
        button.click();
      });
      act(() => {
        logout.focus();
      });
      press(logout, 'Escape');
      expectOpen(button, menu, false);
      expect(document.activeElement).toBe(button);
    });

    it('closes on a second click', () => {
      const { button, menu } = mountSignedIn();
      act(() => {
        button.focus();
        button.click();
      });
      act(() => {
        button.click();
      });
      expectOpen(button, menu, false);
    });

    it('closes on a click outside, but not on a click inside', () => {
      const { button, menu } = mountSignedIn();
      act(() => {
        button.click();
      });
      act(() => {
        menu.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      });
      expectOpen(button, menu, true);
      act(() => {
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      });
      expectOpen(button, menu, false);
    });

    it('closes when focus leaves the button and the menu', () => {
      const { button, menu } = mountSignedIn();
      const outside = document.createElement('button');
      document.body.append(outside);
      act(() => {
        button.focus();
        button.click();
      });
      act(() => {
        outside.focus();
      });
      expectOpen(button, menu, false);
      outside.remove();
    });
  });
});
