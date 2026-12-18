// @vitest-environment happy-dom
// Its own file: the component caches the GitHub answer for the module's lifetime.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { profile } from '@/content/profile';
import GitHubRepos from './githubRepo';

vi.mock('@/content/profile', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/content/profile')>();
  return {
    ...original,
    profile: { ...original.profile, socials: { ...original.profile.socials, github: 'someone' } },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

beforeAll(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response('[]'))),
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

afterEach(() => {
  act(() => {
    root.unmount();
  });
  profile.socials.github = 'someone';
});

const seeAll = () =>
  [...container.querySelectorAll('a')].filter((a) =>
    a.textContent?.startsWith('Voir tous les dépôts sur GitHub'),
  );

it('links to GitHub when GitHub returns no repo, like when every repo is hidden', async () => {
  await render();
  expect(container.querySelectorAll('li')).toHaveLength(0);
  expect(container.querySelector('h3')?.textContent).toBe('Aucun dépôt trouvé');
  expect(container.textContent).not.toContain('Aucun compte GitHub configuré');
  const links = seeAll();
  expect(links).toHaveLength(1);
  expect(links[0].getAttribute('href')).toBe('https://github.com/someone?tab=repositories');
  expect(links[0].target).toBe('_blank');
  expect(links[0].rel).toBe('noopener noreferrer');
  expect(links[0].querySelector('.sr-only')?.textContent).toBe(' (nouvel onglet)');
});

it('says no account is configured, without a link, when the GitHub username is empty', async () => {
  profile.socials.github = '';
  await render();
  expect(container.querySelector('h3')?.textContent).toBe('Aucun dépôt trouvé');
  expect(container.textContent).toContain('Aucun compte GitHub configuré');
  expect(seeAll()).toHaveLength(0);
});
