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

const render = async (onCount?: (count: number | null) => void) => {
  await i18n.changeLanguage('fr');
  root = createRoot(container);
  await act(async () => {
    root.render(createElement(GitHubRepos, { onCount }));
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

const allReposLink = () => {
  const link = [...container.querySelectorAll('a')].find((a) =>
    a.textContent?.startsWith('Voir tous les dépôts sur GitHub'),
  );
  if (!link) throw new Error('no link to all the repos');
  return link;
};

const expectAllReposLink = (link: HTMLAnchorElement) => {
  expect(link.getAttribute('href')).toBe('https://github.com/someone?tab=repositories');
  expect(link.target).toBe('_blank');
  expect(link.rel).toBe('noopener noreferrer');
  expect(link.classList.contains('min-h-11')).toBe(true);
  expect(link.querySelector('.sr-only')?.textContent).toBe(' (nouvel onglet)');
};

it('ends the list with a link to every repo on GitHub', async () => {
  await render();
  const link = allReposLink();
  expectAllReposLink(link);
  const list = container.querySelector('ul');
  if (!list) throw new Error('no list');
  // After the list in document order.
  expect(list.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('says so and links to GitHub when every repo is hidden', async () => {
  profile.hiddenRepos = ['newer', 'older', 'never-pushed'];
  await render();
  expect(cards()).toHaveLength(0);
  expect(container.querySelector('input[type="search"]')).toBeNull();
  expect(container.querySelector('h3')?.textContent).toBe('Aucun dépôt à afficher ici.');
  expect(container.textContent).not.toContain('Aucun dépôt trouvé');
  expectAllReposLink(allReposLink());
});

const search = (value: string) => {
  const input = container.querySelector<HTMLInputElement>('input[type="search"]');
  if (!input) throw new Error('no search field');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

it('reports the displayable repos once, without the forks, and not again while searching', async () => {
  const onCount = vi.fn();
  await render(onCount);
  expect(onCount).toHaveBeenCalledTimes(1);
  expect(onCount).toHaveBeenCalledWith(3);
  search('newer');
  expect(cards()).toHaveLength(1);
  expect(onCount).toHaveBeenCalledTimes(1);
});

it('shows the number of results above the list only while searching', async () => {
  await render();
  const status = () => container.querySelector('p[role="status"]');
  expect(status()?.textContent).toBe('');
  // Present from the start and one line high, so the list does not jump on the first letter.
  expect(status()?.classList.contains('min-h-5')).toBe(true);
  search('er');
  expect(status()?.textContent).toBe('3 résultats');
  search('newer');
  expect(status()?.textContent).toBe('1 résultat');
  search('nothing');
  expect(status()?.textContent).toBe('0 résultat');
  const list = container.querySelector('ul');
  if (!list) throw new Error('no list');
  expect(status()?.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  search('');
  expect(status()?.textContent).toBe('');
});

const button = (name: string) => {
  const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
  if (!found) throw new Error(`no ${name} button`);
  return found;
};

it('shows the date in the mono font and the language name next to its decorative dot', async () => {
  await render();
  const card = cards()[0];
  expect(card.querySelector('.font-mono')?.textContent).toBe(day('2025-05-01T12:00:00Z'));
  const dot = card.querySelector('[aria-hidden="true"].rounded-full');
  expect(dot?.parentElement?.textContent).toBe('TypeScript');
});

it('says when a search matches nothing, and clearing it brings back the whole list', async () => {
  await render();
  const select = container.querySelector('select');
  search('kotlin');
  expect(cards()).toHaveLength(0);
  expect(container.querySelector('ul')?.classList.contains('empty:hidden')).toBe(true);
  expect(container.querySelector('h3')?.textContent).toBe(
    'Aucun dépôt ne correspond à «\u00a0kotlin\u00a0»',
  );
  act(() => {
    button('Effacer la recherche').click();
  });
  expect(cards()).toHaveLength(3);
  const input = container.querySelector<HTMLInputElement>('input[type="search"]');
  expect(input?.value).toBe('');
  expect(document.activeElement).toBe(input);
  expect(select?.value ?? '').toBe('');
  expect(container.querySelector('p[role="status"]')?.textContent).toBe('');
});

it('wraps the no-match title for a 150-character word instead of widening the page', async () => {
  await render();
  const term = 'x'.repeat(150);
  search(term);
  const title = container.querySelector('h3');
  expect(title?.textContent).toBe(`Aucun dépôt ne correspond à «\u00a0${term}\u00a0»`);
  expect([...(title?.classList ?? [])]).toEqual(
    expect.arrayContaining(['w-full', 'min-w-0', '[overflow-wrap:anywhere]']),
  );
});
