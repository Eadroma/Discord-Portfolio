// @vitest-environment happy-dom
// Its own file: the component caches the GitHub answer for the module's lifetime.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import GitHubRepos from './githubRepo';

vi.mock('@/content/profile', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/content/profile')>();
  return {
    ...original,
    profile: {
      ...original.profile,
      hiddenRepos: undefined,
      socials: { ...original.profile.socials, github: 'someone' },
    },
  };
});

const repo = {
  id: 1,
  name: 'vault',
  description: 'About vault',
  html_url: 'https://github.com/someone/vault',
  stargazers_count: 0,
  language: 'Rust',
  pushed_at: '2025-05-01T12:00:00Z',
  updated_at: '2025-05-01T12:00:00Z',
  fork: false,
  archived: false,
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;
const fetchMock = vi.fn();

beforeAll(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it('shows skeletons while loading, then the rate limit in an alert, and Try again loads the list', async () => {
  let answer: (response: Response) => void = () => undefined;
  fetchMock
    .mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)))
    .mockResolvedValueOnce(new Response(JSON.stringify([repo])));
  const onCount = vi.fn();
  await i18n.changeLanguage('fr');
  root = createRoot(container);
  await act(async () => {
    root.render(createElement(GitHubRepos, { onCount }));
    await settle();
  });

  const status = container.querySelector('div[role="status"]');
  expect(status?.querySelector('.sr-only')?.textContent).toBe('Chargement des dépôts');
  const skeleton = status?.querySelector('[aria-hidden="true"]');
  // Pulses only when the visitor has not asked for reduced motion.
  expect(skeleton?.classList.contains('motion-safe:animate-pulse')).toBe(true);
  expect(skeleton?.classList.contains('animate-pulse')).toBe(false);
  // Same heights as the real toolbar and rows below sm: the search block is not squashed by flex-1 in a column.
  const [search, filter] = [...(skeleton?.firstElementChild?.children ?? [])];
  expect([...search.classList]).toEqual(expect.arrayContaining(['h-11', 'sm:flex-1']));
  expect(search.classList.contains('flex-1')).toBe(false);
  expect(filter.classList.contains('h-11')).toBe(true);
  const row = skeleton?.querySelector('.divide-y > div');
  const details = row?.children[1];
  expect([...(details?.classList ?? [])]).toEqual(
    expect.arrayContaining(['flex-col', 'gap-1', 'sm:flex-row']),
  );
  // Description on two lines (line-clamp-2), language on one.
  expect(
    [...(details?.children ?? [])].map((line) => [...line.classList].find((c) => /^h-\d/.test(c))),
  ).toEqual(['h-10', 'h-5']);

  await act(async () => {
    answer(new Response('', { status: 403 }));
    await settle();
  });
  expect(container.querySelector('div[role="status"]')).toBeNull();
  const alert = container.querySelector('[role="alert"]');
  // A load nobody asked to retry leaves the focus where it was.
  expect(document.activeElement).toBe(document.body);
  expect(alert?.textContent).toContain('Les dépôts ne se chargent pas pour l’instant');
  expect(alert?.textContent).toContain('GitHub limite les requêtes de ton réseau');
  const link = alert?.querySelector('a');
  expect(link?.getAttribute('href')).toBe('https://github.com/someone?tab=repositories');
  expect(link?.textContent).toContain('Voir tous les dépôts sur GitHub');
  expect(onCount).toHaveBeenLastCalledWith(null);
  expect(container.querySelectorAll('li')).toHaveLength(0);

  const retry = [...(alert?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent === 'Réessayer',
  );
  if (!retry) throw new Error('no retry button');
  await act(async () => {
    retry.click();
    await settle();
  });

  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(container.querySelectorAll('li')).toHaveLength(1);
  expect(onCount).toHaveBeenLastCalledWith(1);
  expect(document.activeElement).toBe(container.querySelector('input[type="search"]'));
});

it('keeps the focus in the panel during a retry, and on the new alert when it fails again', async () => {
  // The list loaded above is cached for the module's lifetime: load a fresh copy of the component.
  vi.resetModules();
  const { default: Fresh } = await import('./githubRepo');
  let answer: (response: Response) => void = () => undefined;
  fetchMock
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
  root = createRoot(container);
  await act(async () => {
    root.render(createElement(Fresh));
    await settle();
  });
  const retry = [...container.querySelectorAll('[role="alert"] button')].find(
    (b) => b.textContent === 'Réessayer',
  );
  if (!(retry instanceof HTMLButtonElement)) throw new Error('no retry button');
  retry.focus();
  await act(async () => {
    retry.click();
    await settle();
  });
  // Skeletons now: the focus waits on the panel, not on the body.
  expect(container.querySelector('div[role="status"]')).not.toBeNull();
  expect(document.activeElement).toBe(container.querySelector('section'));

  await act(async () => {
    answer(new Response('', { status: 403 }));
    await settle();
  });
  const alert = container.querySelector('[role="alert"]');
  expect(alert?.textContent).toContain('GitHub limite les requêtes');
  expect(document.activeElement).toBe(alert);
});
