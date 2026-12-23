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
    (a) => a.querySelector('h3')?.textContent === title,
  );
  if (!found) throw new Error(`no card for ${title}`);
  return found;
};

const link = (title: string) => {
  const found = card(title).querySelector('a');
  if (!found) throw new Error(`no link for ${title}`);
  return found;
};

it('names the section with a visually hidden h2, like the tab', () => {
  const heading = container.querySelector('section > h2');
  expect(heading?.textContent).toBe('Projets');
  expect(heading?.classList.contains('sr-only')).toBe(true);
  expect(container.querySelector('section')?.getAttribute('aria-labelledby')).toBe(heading?.id);
});

it('shows at most three cards, titled with h3', () => {
  expect(container.querySelectorAll('article h2')).toHaveLength(0);
  expect([...container.querySelectorAll('article h3')].map((h) => h.textContent)).toEqual([
    'With study',
    'No study',
    'Alt is title',
  ]);
});

// textContent includes the sr-only text, so it is the accessible name (the arrows are aria-hidden SVGs).
const visible = (a: HTMLAnchorElement) =>
  [...a.querySelectorAll('span')].find((s) => !s.classList.contains('sr-only'))?.firstChild
    ?.textContent;

it('says where each link leads and names it with the project title', () => {
  const study = link('With study');
  expect(visible(study)).toBe('Étude de cas');
  expect(study.textContent).toBe('Étude de cas : With study');
  expect(study.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

  const code = link('No study');
  expect(visible(code)).toBe('Voir sur GitHub');
  expect(code.textContent).toBe('Voir sur GitHub : No study (nouvel onglet)');
  expect(code.querySelector('.sr-only')?.textContent).toBe(' : No study (nouvel onglet)');
  expect(code.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
});

it('renders no 16:9 block for a project without images, so the card starts with its title', () => {
  const article = card('No study');
  expect(article.querySelector('.aspect-video')).toBeNull();
  expect(article.querySelector('img')).toBeNull();
  expect(article.firstElementChild?.querySelector('h3')?.textContent).toBe('No study');
});

it('keeps the 16:9 block and its img for a project with an image', () => {
  const frame = card('With study').querySelector('.aspect-video');
  expect(frame?.classList.contains('bg-secondary')).toBe(true);
  expect(frame?.querySelector('img')?.getAttribute('src')).toBe('/projects/missing.png');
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

it('gives cards of a row the same height, with the link at the bottom and the whole summary', () => {
  const article = card('With study');
  // Grid items stretch; the li passes that height to the article, whose body and summary fill it.
  expect(article.parentElement?.classList.contains('flex')).toBe(true);
  expect([...article.classList]).toEqual(expect.arrayContaining(['flex', 'flex-col', 'w-full']));
  const summary = article.querySelector('p');
  expect(summary?.classList.contains('flex-1')).toBe(true);
  expect(summary?.parentElement?.classList.contains('flex-1')).toBe(true);
  expect(summary?.className).not.toMatch(/line-clamp/);
  // Stack chips carry no language color dot.
  expect(article.querySelector('ul li span')).toBeNull();
});
