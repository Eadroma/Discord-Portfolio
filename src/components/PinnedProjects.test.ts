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
        // A written section makes it a case study (hasWrittenStudy); the image alone would not.
        {
          ...base,
          slug: 'with-study',
          repo: 'WithStudy',
          title: 'With study',
          problem: { en: 'Why', fr: 'Pourquoi' },
          images: [{ src: '/projects/missing.png', alt: { en: 'Cover', fr: 'Capture' } }],
        },
        {
          ...base,
          slug: 'no-study',
          repo: 'NoStudy',
          title: 'No study',
          demo: 'https://no-study.example',
        },
        {
          ...base,
          slug: 'alt-is-title',
          repo: 'AltIsTitle',
          title: 'Alt is title',
          demo: 'https://alt-is-title.example',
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

  // Secondary links: a short visible label, the full name in aria-label.
  const code = link('No study');
  expect(code.textContent).toBe('GitHub');
  expect(code.getAttribute('aria-label')).toBe('Voir No study sur GitHub (nouvel onglet)');
  expect(code.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
});

// The mocked list is mixed; this renders it again with no image at all, then puts the images back.
const renderWithoutImages = () => {
  const projects = profile.projects ?? [];
  const saved = projects.map((project) => project.images);
  for (const project of projects) delete project.images;
  act(() => {
    root.render(createElement(MemoryRouter, null, createElement(PinnedProjects)));
  });
  return () => {
    projects.forEach((project, i) => {
      if (saved[i]) project.images = saved[i];
    });
  };
};

it('renders no 16:9 block when no pinned project has an image, so cards start with their title', () => {
  const restore = renderWithoutImages();
  try {
    expect(container.querySelectorAll('article')).toHaveLength(3);
    expect(container.querySelector('.aspect-video')).toBeNull();
    const article = card('No study');
    expect(article.querySelector('img')).toBeNull();
    expect(article.firstElementChild?.querySelector('h3')?.textContent).toBe('No study');
  } finally {
    restore();
  }
});

it('keeps the 16:9 block and its img for a project with an image', () => {
  const frame = card('With study').querySelector('.aspect-video');
  expect(frame?.classList.contains('bg-secondary')).toBe(true);
  expect(frame?.querySelector('img')?.getAttribute('src')).toBe('/projects/missing.png');
});

it('gives every card of a mixed list the 16:9 block, with an aria-hidden name where there is no image', () => {
  const articles = [...container.querySelectorAll('article')];
  expect(articles).toHaveLength(3);
  for (const article of articles) expect(article.querySelector('.aspect-video')).not.toBeNull();

  const frame = card('No study').querySelector('.aspect-video');
  expect(frame?.classList.contains('bg-secondary')).toBe(true);
  expect(frame?.querySelector('img')).toBeNull();
  const filler = frame?.firstElementChild;
  expect(filler?.textContent).toBe('No study');
  expect(filler?.getAttribute('aria-hidden')).toBe('true');
  expect([...(filler?.classList ?? [])]).toEqual(
    expect.arrayContaining(['font-mono', 'text-[13px]', 'text-muted-foreground', 'text-center']),
  );
  // The real title stays the h3 below the block.
  expect(card('No study').querySelector('h3')?.textContent).toBe('No study');
});

it('wraps a long name without spaces inside the filler and in the title, instead of overflowing', () => {
  const filler = card('No study').querySelector('.aspect-video > span');
  expect([...(filler?.classList ?? [])]).toEqual(
    expect.arrayContaining(['px-4', 'text-center', '[overflow-wrap:anywhere]', 'overflow-hidden']),
  );
  for (const h3 of container.querySelectorAll('article h3')) {
    expect(h3.classList.contains('[overflow-wrap:anywhere]')).toBe(true);
  }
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

const links = (title: string) => [...card(title).querySelectorAll('a')];

it('adds the demo link next to the main one, in a new tab and named with the project', () => {
  const [code, demo] = links('No study');
  expect(code.getAttribute('href')).toBe(`https://github.com/${profile.socials.github}/NoStudy`);
  expect(demo.getAttribute('href')).toBe('https://no-study.example');
  expect(demo.target).toBe('_blank');
  expect(demo.rel).toBe('noopener noreferrer');
  expect(demo.textContent).toBe('Démo');
  expect(demo.getAttribute('aria-label')).toBe('Voir la démo de No study (nouvel onglet)');
  expect(demo.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  // Same look and 44 px target as the GitHub link, and no link inside another.
  expect(demo.className).toBe(code.className);
  expect(demo.classList.contains('min-h-11')).toBe(true);
  expect(demo.classList.contains('focus-visible:ring-2')).toBe(true);
  expect(card('No study').querySelector('a a')).toBeNull();
});

it('shows no demo link on a card without a demo', () => {
  const found = links('With study');
  expect(found).toHaveLength(2);
  for (const a of found) expect(a.textContent).not.toContain('Démo');
});

it('shows the GitHub link on every card, with or without an image', () => {
  for (const [title, repo] of [
    ['With study', 'WithStudy'],
    ['No study', 'NoStudy'],
    ['Alt is title', 'AltIsTitle'],
  ]) {
    const github = links(title).find((a) => a.textContent === 'GitHub');
    expect(github?.getAttribute('href')).toBe(
      `https://github.com/${profile.socials.github}/${repo}`,
    );
    expect(github?.target).toBe('_blank');
  }
});

it('says « Voir le projet » for a page with only a cover, « Étude de cas » once a section is written', () => {
  expect(visible(links('Alt is title')[0])).toBe('Voir le projet');
  expect(visible(links('With study')[0])).toBe('Étude de cas');
});

it('orders project page, GitHub, then demo on a card with all three, with nothing nested', () => {
  const article = card('Alt is title');
  const [study, github, demo] = links('Alt is title');
  expect(links('Alt is title')).toHaveLength(3);
  expect(study.getAttribute('href')).toBe('/projets/alt-is-title');
  expect(study.target).toBe('');
  expect(study.textContent).toBe('Voir le projet : Alt is title');
  expect(github.getAttribute('aria-label')).toBe('Voir Alt is title sur GitHub (nouvel onglet)');
  expect(demo.getAttribute('href')).toBe('https://alt-is-title.example');
  expect(demo.target).toBe('_blank');
  expect(demo.rel).toBe('noopener noreferrer');
  expect(demo.getAttribute('aria-label')).toBe('Voir la démo de Alt is title (nouvel onglet)');
  expect(article.querySelector('a a')).toBeNull();
});

it('labels the demo link in English too', async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  expect(links('No study')[1].textContent).toBe('Demo');
  expect(links('No study')[1].getAttribute('aria-label')).toBe('View the No study demo (new tab)');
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

it('keeps the 16:9 block after an image error, with the img hidden inside it', () => {
  const article = card('With study');
  const img = article.querySelector('img');
  if (!img) throw new Error('cover not rendered');

  act(() => {
    img.dispatchEvent(new Event('error'));
  });

  const frame = article.querySelector('.aspect-video');
  expect(frame).not.toBeNull();
  expect(frame?.querySelector('img')).toBe(img);
  expect(img.hidden).toBe(true);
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
