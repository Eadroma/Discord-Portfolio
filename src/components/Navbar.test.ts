import { afterEach, describe, expect, it, vi } from 'vitest';
import Navbar from './Navbar';

describe('Navbar page links', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('brings the visitor back to the top from the Profile link, which keeps the same path', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('window', { scrollTo });
    const profileLink = Navbar.pageLinks.find((link) => link.id === 'profile');
    profileLink?.onClick();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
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
