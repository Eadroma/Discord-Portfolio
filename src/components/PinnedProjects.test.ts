// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { profile } from '@/content/profile';
import PinnedProjects from './PinnedProjects';

vi.mock('@/content/profile', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/content/profile')>();
  const base = { summary: { en: 'Summary', fr: 'Résumé' }, stack: ['TypeScript'] };
  return {
    ...original,
    profile: {
      ...original.profile,
      projects: [
        // Any image counts as a written case study (hasCaseStudy).
        {
          ...base,
          slug: 'with-study',
          repo: 'WithStudy',
          title: 'With study',
          images: [{ src: '/projects/missing.png', alt: { en: 'Cover', fr: 'Capture' } }],
        },
        { ...base, slug: 'no-study', repo: 'NoStudy', title: 'No study' },
        {
          ...base,
          slug: 'alt-is-title',
          repo: 'AltIsTitle',
          title: 'Alt is title',
          images: [{ src: '/projects/a.png', alt: { en: 'Alt is title', fr: 'alt is title' } }],
        },
        { ...base, slug: 'fourth', repo: 'Fourth', title: 'Fourth' },
      ],
    },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  await i18n.changeLanguage('fr');
  root = createRoot(container);
  act(() => {
    root.render(createElement(MemoryRouter, null, createElement(PinnedProjects)));
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
});

const card = (title: string) => {
  const found = [...container.querySelectorAll('article')].find(
    (a) => a.querySelector('h2')?.textContent === title,
  );
  if (!found) throw new Error(`no card for ${title}`);
  return found;
};

const link = (title: string) => {
  const found = card(title).querySelector('a');
  if (!found) throw new Error(`no link for ${title}`);
  return found;
};

it('shows at most three cards, titled with h2', () => {
  expect([...container.querySelectorAll('article h2')].map((h) => h.textContent)).toEqual([
    'With study',
    'No study',
    'Alt is title',
  ]);
});

it('names each link with its project title', () => {
  expect(link('With study').getAttribute('aria-label')).toBe('Étude de cas : With study');
  expect(link('With study').textContent).toBe('Étude de cas');
  expect(link('No study').getAttribute('aria-label')).toBe(
    'Voir le code : No study (nouvel onglet)',
  );
});

it('renders no img for a project without images, only the 16:9 background', () => {
  const frame = card('No study').querySelector('.aspect-video');
  expect(frame?.classList.contains('bg-secondary')).toBe(true);
  expect(frame?.querySelector('img')).toBeNull();
  expect(frame?.textContent).toBe('');
});

it('uses the localized alt, and an empty one when it only repeats the title', () => {
  expect(card('With study').querySelector('img')?.getAttribute('alt')).toBe('Capture');
  expect(card('Alt is title').querySelector('img')?.getAttribute('alt')).toBe('');
});

it('sends a card with a case study to its project page', () => {
  const a = link('With study');
  expect(a.getAttribute('href')).toBe('/projets/with-study');
  expect(a.target).toBe('');
});

it('sends a card without a case study to GitHub in a new tab', () => {
  const a = link('No study');
  expect(a.getAttribute('href')).toBe(`https://github.com/${profile.socials.github}/NoStudy`);
  expect(a.target).toBe('_blank');
  expect(a.rel).toBe('noopener noreferrer');
});

it('hides a cover that fails to load, leaving the neutral background', () => {
  const img = card('With study').querySelector('img');
  if (!img) throw new Error('cover not rendered');
  expect(img.hidden).toBe(false);

  act(() => {
    img.dispatchEvent(new Event('error'));
  });

  // [hidden] is display: none in browsers (happy-dom skips that UA rule), so no broken-image icon.
  expect(img.hidden).toBe(true);
  expect(img.parentElement?.classList.contains('bg-secondary')).toBe(true);
});
