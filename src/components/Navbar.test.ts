import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
