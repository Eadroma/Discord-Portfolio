// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@/i18n';
import Home from './Home';

// The panels' content has its own tests; here only the tabs, the repo count and the anchors matter.
const mocks = vi.hoisted(() => ({
  socials: { github: 'octocat', linkedin: '' },
  onCount: undefined as ((count: number | null) => void) | undefined,
}));
vi.mock('@/components', () => ({
  PersonalCard: () => <header />,
  PinnedProjects: () => null,
  GithubRepo: ({ onCount }: { onCount: (count: number | null) => void }) => {
    mocks.onCount = onCount;
    return null;
  },
  ExperienceCard: () => null,
  AboutPanel: () => <aside />,
}));
vi.mock('@/content/profile', () => ({ profile: { socials: mocks.socials } }));

let container: HTMLDivElement;
let root: Root;
const scrollIntoView = vi.fn();

beforeEach(() => {
  mocks.socials.github = 'octocat';
  mocks.onCount = undefined;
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

const tabLabels = () => [...container.querySelectorAll('[role=tab]')].map((tab) => tab.textContent);

it('shows Projects, Experience and Repositories in that order, Projects without an anchor', () => {
  open('/');
  expect(tabLabels()).toEqual(['Projects', 'Experience', 'Repositories']);
  expect(selectedId()).toBe('projets-tab');
  open('/#inconnu');
  expect(selectedId()).toBe('projets-tab');
  expect(scrollIntoView).not.toHaveBeenCalled();
});

it('adds the repo count once the list has loaded, and none if it failed', () => {
  open('/');
  expect(container.querySelector('#depots-panel > div')?.className).toContain('min-h-');
  act(() => {
    mocks.onCount?.(12);
  });
  expect(tabLabels().at(-1)).toBe('Repositories · 12');
  expect(container.querySelector('#depots-panel > div')?.className ?? '').not.toContain('min-h-');
  act(() => {
    mocks.onCount?.(null);
  });
  expect(tabLabels().at(-1)).toBe('Repositories');
});

it('renders no repos tab nor panel without a GitHub username, and /#depots opens Projects', () => {
  mocks.socials.github = '';
  open('/#depots');
  expect(tabLabels()).toEqual(['Projects', 'Experience']);
  expect(container.querySelector('#depots-panel')).toBeNull();
  expect(selectedId()).toBe('projets-tab');
});

it('opens the tab of /#depots on load, scrolls to the tabs and focuses it', () => {
  open('/#depots');
  expect(selectedId()).toBe('depots-tab');
  expect(container.querySelector<HTMLElement>('#depots-panel')?.hidden).toBe(false);
  expect(scrollIntoView).toHaveBeenCalled();
  expect(document.activeElement?.id).toBe('depots-tab');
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
  expect(selectedId()).toBe('projets-tab');
});

it('puts the clicked tab in the URL, replacing the entry and without scrolling', () => {
  const router = open('/');
  act(() => {
    container.querySelector<HTMLButtonElement>('#depots-tab')?.click();
  });
  expect(selectedId()).toBe('depots-tab');
  expect(router.state.location.hash).toBe('#depots');
  expect(router.state.historyAction).toBe('REPLACE');
  expect(scrollIntoView).not.toHaveBeenCalled();
  act(() => {
    container.querySelector<HTMLButtonElement>('#projets-tab')?.click();
  });
  expect(selectedId()).toBe('projets-tab');
  expect(router.state.location.hash).toBe('#projets');
});

it('puts the tab list right under the profile header, in the same card', () => {
  open('/');
  const tabs = container.querySelector('[role=tablist]');
  expect(tabs?.parentElement?.previousElementSibling?.tagName).toBe('HEADER');
});

it('renders the About panel after the tab panels, the profile details only there', () => {
  open('/');
  const panel = container.querySelector('aside');
  expect(panel).not.toBeNull();
  const panels = container.querySelector('#projets-panel');
  expect(panels?.compareDocumentPosition(panel as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(container.querySelectorAll('aside')).toHaveLength(1);
});
