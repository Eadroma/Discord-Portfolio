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
    expect(others.map((link) => link.onClick)).toEqual([undefined, undefined]);
  });
});

describe('Navbar current page', () => {
  it.each([
    ['/', '', 'profile'],
    ['/', '#projets', 'projects'],
    ['/projets/x', '', 'projects'],
    ['/contact', '', 'contact'],
    ['/nope', '', null],
    ['/admin', '', null],
  ])('%s%s marks %s', (pathname, hash, expected) => {
    expect(Navbar.currentPage(pathname, hash)).toBe(expected);
  });
});
