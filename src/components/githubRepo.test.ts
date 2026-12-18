// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { profile } from '@/content/profile';
import type { Repository } from '@/lib/repos';
import GitHubRepos from './githubRepo';

vi.mock('@/content/profile', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/content/profile')>();
  return {
    ...original,
    profile: { ...original.profile, socials: { ...original.profile.socials, github: 'someone' } },
  };
});

const repo = (name: string, pushed_at: string | null, extra: Partial<Repository> = {}) => ({
  id: name.length * 31 + (pushed_at?.length ?? 0),
  name,
  description: `About ${name}`,
  html_url: `https://github.com/someone/${name}`,
  stargazers_count: 0,
  language: 'TypeScript',
  pushed_at,
  // A bulk description edit bumps updated_at on every repo: the card must not show it.
  updated_at: '2026-03-20T12:00:00Z',
  fork: false,
  archived: false,
  ...extra,
});

const repos = [
  repo('older', '2024-02-01T12:00:00Z', { stargazers_count: 40 }),
  repo('newer', '2025-05-01T12:00:00Z'),
  repo('never-pushed', null),
  repo('forked', '2026-01-01T12:00:00Z', { fork: true }),
];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  // The component caches the request for the tab's lifetime, so every test sees this one answer.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(repos)))),
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const render = async () => {
  await i18n.changeLanguage('fr');
  root = createRoot(container);
  await act(async () => {
    root.render(createElement(GitHubRepos));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  profile.hiddenRepos = undefined;
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
});

const cards = () => [...container.querySelectorAll('li')];
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('fr', { year: 'numeric', month: 'short', day: 'numeric' });

it('shows on each card the push date the list is sorted by', async () => {
  await render();
  const shown = cards();
  expect(shown.map((li) => li.querySelector('span[title]')?.textContent)).toEqual([
    'newer',
    'older',
    'never-pushed',
  ]);
  expect(shown[0].textContent).toContain(day('2025-05-01T12:00:00Z'));
  expect(shown[1].textContent).toContain(day('2024-02-01T12:00:00Z'));
  expect(container.textContent).not.toContain(day('2026-03-20T12:00:00Z'));
});

it('shows the empty state when every repo is filtered out', async () => {
  profile.hiddenRepos = ['newer', 'older', 'never-pushed'];
  await render();
  expect(cards()).toHaveLength(0);
  expect(container.querySelector('h3')?.textContent).toBe(i18n.t('github.noRepositories'));
  expect(container.querySelector('input[type="search"]')).toBeNull();
});
