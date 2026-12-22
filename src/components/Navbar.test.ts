import { afterEach, describe, expect, it, vi } from 'vitest';
import Navbar from './Navbar';

describe('Navbar page links', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('brings the visitor back to the top from the Profile link, focus included', () => {
    const scrollTo = vi.fn();
    const focus = vi.fn();
    const querySelector = vi.fn(() => ({ focus }));
    vi.stubGlobal('window', { scrollTo });
    vi.stubGlobal('document', { querySelector });
    const profileLink = Navbar.pageLinks.find((link) => link.id === 'profile');
    profileLink?.onClick();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    // The start of the main content (PageTransition's wrapper), without a second scroll.
    expect(querySelector).toHaveBeenCalledWith('main > [tabindex="-1"]');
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
