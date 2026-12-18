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

const link = (title: string) => {
  const card = [...container.querySelectorAll('a')].find((a) => a.textContent?.includes(title));
  if (!card) throw new Error(`no card for ${title}`);
  return card;
};

it('sends a card with a case study to its project page', () => {
  const card = link('With study');
  expect(card.getAttribute('href')).toBe('/projets/with-study');
  expect(card.target).toBe('');
});

it('sends a card without a case study to GitHub in a new tab', () => {
  const card = link('No study');
  expect(card.getAttribute('href')).toBe(`https://github.com/${profile.socials.github}/NoStudy`);
  expect(card.target).toBe('_blank');
  expect(card.rel).toBe('noopener noreferrer');
  expect(card.querySelector('.sr-only')?.textContent).toBe('(nouvel onglet)');
});

it('hides a cover that fails to load, leaving the neutral background', () => {
  const img = link('With study').querySelector('img');
  if (!img) throw new Error('cover not rendered');
  expect(img.hidden).toBe(false);

  act(() => {
    img.dispatchEvent(new Event('error'));
  });

  // [hidden] is display: none in browsers (happy-dom skips that UA rule), so no broken-image icon.
  expect(img.hidden).toBe(true);
  expect(img.parentElement?.classList.contains('bg-secondary')).toBe(true);
});
