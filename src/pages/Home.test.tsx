// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@/i18n';
import Home from './Home';

// The panels' content has its own tests; here only the tabs and the anchors matter.
vi.mock('@/components', () => ({
  PersonalCard: () => null,
  PinnedProjects: () => null,
  GithubRepo: () => null,
  ExperienceCard: () => null,
}));
vi.mock('@/components/ConnectedAccounts', () => ({ default: () => null }));

let container: HTMLDivElement;
let root: Root;
const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockReset();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  // happy-dom has no FontFaceSet.
  Object.defineProperty(document, 'fonts', {
    value: { ready: Promise.resolve() },
    configurable: true,
  });
  HTMLElement.prototype.animate = vi.fn();
  HTMLElement.prototype.getAnimations = () => [];
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.unstubAllGlobals();
});

const open = (url: string) => {
  const router = createMemoryRouter([{ path: '/', element: <Home /> }], {
    initialEntries: [url],
  });
  act(() => {
    root.render(<RouterProvider router={router} />);
  });
  return router;
};
const selectedId = () => container.querySelector('[aria-selected=true]')?.id;

it('opens "About" without an anchor, and on an unknown one, without scrolling', () => {
  open('/');
  expect(selectedId()).toBe('profil-tab');
  open('/#inconnu');
  expect(selectedId()).toBe('profil-tab');
  expect(scrollIntoView).not.toHaveBeenCalled();
});

it('opens the tab of /#projets on load, scrolls to the tabs and focuses it', () => {
  open('/#projets');
  expect(selectedId()).toBe('projets-tab');
  expect(scrollIntoView).toHaveBeenCalled();
  expect(document.activeElement?.id).toBe('projets-tab');
});

it('follows a hash change', async () => {
  const router = open('/');
  await act(() => router.navigate('/#parcours'));
  expect(selectedId()).toBe('parcours-tab');
  expect(container.querySelector<HTMLElement>('#parcours-panel')?.hidden).toBe(false);
  await act(() => router.navigate('/'));
  expect(selectedId()).toBe('profil-tab');
});

it('puts the clicked tab in the URL, replacing the entry and without scrolling', () => {
  const router = open('/');
  act(() => {
    container.querySelector<HTMLButtonElement>('#projets-tab')?.click();
  });
  expect(selectedId()).toBe('projets-tab');
  expect(router.state.location.hash).toBe('#projets');
  expect(router.state.historyAction).toBe('REPLACE');
  expect(scrollIntoView).not.toHaveBeenCalled();
  act(() => {
    container.querySelector<HTMLButtonElement>('#profil-tab')?.click();
  });
  expect(selectedId()).toBe('profil-tab');
  expect(router.state.location.hash).toBe('');
});
