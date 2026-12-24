// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { DISCORD_USER_KEY } from '@/lib/discord';
import Navbar, { SITE_HEADER_ID } from './Navbar';
import { PAGE_CONTENT_ID } from './PageTransition';

describe('Navbar page links', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('brings the visitor back to the top from the Profile link, focus included', () => {
    const scrollTo = vi.fn();
    const focus = vi.fn();
    const getElementById = vi.fn(() => ({ focus }));
    vi.stubGlobal('window', { scrollTo });
    vi.stubGlobal('document', { getElementById });
    const profileLink = Navbar.pageLinks.find((link) => link.id === 'profile');
    profileLink?.onClick();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    // The start of the main content (PageTransition's wrapper), without a second scroll.
    expect(getElementById).toHaveBeenCalledWith(PAGE_CONTENT_ID);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('leaves the other links to the router', () => {
    const others = Navbar.pageLinks.filter((link) => link.id !== 'profile');
    expect(others.map((link) => link.onClick)).toEqual([undefined]);
  });
});

describe('Navbar current page', () => {
  it('has no Projects link: the Projects tab sits under the profile header', () => {
    expect(Navbar.pageLinks.map((link) => link.id)).toEqual(['profile', 'contact']);
    expect(Navbar.pageLinks.find((link) => link.id === 'profile')?.to).toBe('/');
  });

  // The hash (#projets, #parcours, #depots) only picks a tab: Profile stays the current page.
  it.each([
    ['/', 'profile'],
    ['/#projets', 'profile'],
    ['/#parcours', 'profile'],
    ['/#depots', 'profile'],
    ['/projets/arkan', 'profile'],
    ['/contact', 'contact'],
    ['/nope', null],
    ['/admin', null],
  ])('%s marks %s', (url, expected) => {
    expect(Navbar.currentPage(new URL(url, 'https://eadroma.dev').pathname)).toBe(expected);
  });
});

describe('Navbar header', () => {
  // Contact finds the navbar by this id to scroll a focused element clear of it.
  it('carries SITE_HEADER_ID', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Navbar)));
    expect(html).toContain(`<header id="${SITE_HEADER_ID}"`);
  });
});

// Contact has its own login button, the only one that keeps the draft (#161, option A).
describe('Navbar login button', () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // Recent Node versions ship their own (unusable without a file) localStorage, which hides happy-dom's.
  const store = new Map<string, string>();
  const memoryStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  };
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    store.clear();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function mount(path: string) {
    vi.stubGlobal('localStorage', memoryStorage);
    vi.stubEnv('VITE_DISCORD_CLIENT_ID', '123');
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root.render(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Navbar)));
    });
  }

  const loginButton = () =>
    container.querySelector(`button[aria-label="${i18n.t('header.CTA.login')}"]`);
  const accountMenu = () => container.querySelector('button[aria-haspopup="true"]');
  const signIn = () => {
    store.set(
      DISCORD_USER_KEY,
      JSON.stringify({ id: '1', username: 'nelly', globalName: null, avatar: null }),
    );
  };

  // The same addresses the router sends to Contact: case and trailing slash do not count.
  it.each(['/contact', '/contact/', '/Contact'])(
    'is not rendered on %s for a signed-out visitor, nor kept in place',
    (path) => {
      mount(path);
      expect(loginButton()).toBeNull();
      // No placeholder: theme and language stay the last controls, against the edge.
      expect(container.querySelector('.ml-auto')?.childElementCount).toBe(2);
    },
  );

  it.each(['/', '/contact/x', '/projets/arkan', '/nope'])('stays on %s', (path) => {
    mount(path);
    expect(loginButton()).not.toBeNull();
    expect(container.querySelector('.ml-auto')?.childElementCount).toBe(3);
  });

  it('keeps the account menu on /contact once signed in', () => {
    signIn();
    mount('/contact');
    expect(accountMenu()).not.toBeNull();
    expect(loginButton()).toBeNull();
  });

  it('follows a sign-in and a sign-out while on /contact', () => {
    mount('/contact');
    signIn();
    act(() => {
      window.dispatchEvent(new Event('discord-auth-change'));
    });
    expect(accountMenu()).not.toBeNull();
    store.clear();
    act(() => {
      window.dispatchEvent(new Event('discord-auth-change'));
    });
    expect(accountMenu()).toBeNull();
    expect(loginButton()).toBeNull();
  });
});
