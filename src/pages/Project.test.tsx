// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from '@/locales/fr.json';
import type { Project } from '@/content/types';
import ProjectPage from './Project';

// An in-memory profile: the test studies never touch profile.json.
const data = vi.hoisted(() => ({ projects: [] as Project[] }));
vi.mock('@/content/profile', () => ({
  profile: { socials: { github: 'someone' }, projects: data.projects },
  localize: (text: { en: string; fr: string }, language?: string) =>
    language?.startsWith('fr') ? text.fr : text.en,
}));

const both = (s: string) => ({ en: s, fr: s });

/** Renders `project`'s page; `others` come after it in profile.projects. */
function render(project: Project, hash = '', others: Project[] = []) {
  data.projects.splice(0, data.projects.length, project, ...others);
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[`/projets/${project.slug}${hash}`]}>
      <Routes>
        <Route path="/projets/:slug" element={<ProjectPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const bare: Project = { slug: 'test', repo: 'Test', title: 'Test', summary: both(''), stack: [] };

/** A case study with every field written. */
const full: Project = {
  slug: 'complet',
  repo: 'Complet',
  title: 'Complet',
  summary: both('Un résumé.'),
  stack: ['Rust', 'Tauri'],
  role: both('Seul développeur'),
  period: both('2025'),
  projectStatus: 'done',
  demo: 'https://example.com',
  images: [
    { src: '/projects/a.png', alt: both('Capture principale.') },
    { src: '/projects/b.png', alt: both('Autre capture.') },
  ],
  problem: both('Le problème réel.'),
  choices: [
    { title: both('Premier'), text: both('Pourquoi.') },
    { title: both('Second'), text: both('Parce que.') },
  ],
  result: both('Le résultat.'),
  lessons: both('Leçon.'),
};

/** A case study with some sections missing: no choices, no result, no image. */
const partial: Project = {
  ...bare,
  slug: 'partiel',
  title: 'Partiel',
  problem: both('Le problème.'),
  lessons: both('Leçon.'),
};

const tocOf = (html: string) =>
  new RegExp(`<nav aria-label="${fr.projectPage.toc}".*?</nav>`).exec(html)?.[0] ?? '';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'fr', resources: { fr: { translation: fr } } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('ProjectPage', () => {
  it('renders written sections with anchors that clear the bar on mobile', () => {
    const html = render({ ...bare, problem: both('Le problème réel.'), lessons: both('Leçon.') });
    expect(html).toMatch(
      /id="probleme" tabindex="-1" class="[^"]*\bscroll-mt-28\b[^"]*\bsm:scroll-mt-20\b/,
    );
    expect(html).toContain('id="retenu"');
    expect(html).not.toContain('id="choix"');
    expect(html).not.toContain('id="resultat"');
    expect(html).not.toContain(fr.projects.soon);
  });

  it('shows a Slot for every empty field in development', () => {
    const html = render(bare);
    expect(html).toContain(fr.projectPage.slot.summary);
    expect(html).toContain(fr.projectPage.slot.cover);
    expect(html.split(fr.projectPage.slot.fact).length - 1).toBe(4);
    expect(html).toContain(fr.projects.soon);
  });

  it('hides empty fact rows in production and keeps filled ones', () => {
    vi.stubEnv('DEV', false);
    const html = render({
      ...bare,
      role: both('Seul développeur'),
      projectStatus: 'ongoing',
      stack: ['Rust'],
    });
    expect(html).not.toContain(fr.projectPage.slot.fact);
    expect(html).not.toContain(fr.projects.facts.period);
    expect(html).toContain('Seul développeur');
    expect(html).toContain(fr.projects.projectStatus.ongoing);
    expect(html).toContain('Rust');
    expect(html).toContain('href="/contact"');
  });

  it('renders no empty cover wrapper in production', () => {
    vi.stubEnv('DEV', false);
    const html = render(bare);
    expect(html).not.toContain(fr.projectPage.slot.cover);
    expect(html).not.toContain('<figure');
    expect(html).not.toContain(fr.projectPage.toc);
    expect(html).toContain(fr.projects.soon);
  });

  it('scrolls to the section named by the hash, and ignores an empty or unknown one', () => {
    const scrolled: string[] = [];
    vi.stubGlobal('document', {
      getElementById: (id: string) =>
        id === 'resultat' || id === 'é'
          ? { scrollIntoView: () => scrolled.push(id), focus: () => undefined }
          : null,
    });
    ProjectPage.scrollToHash('#resultat');
    ProjectPage.scrollToHash('#%C3%A9');
    ProjectPage.scrollToHash('#absent');
    ProjectPage.scrollToHash('#');
    ProjectPage.scrollToHash('');
    expect(scrolled).toEqual(['resultat', 'é']);
  });

  it('renders the page and does not throw on a malformed hash', () => {
    const html = render({ ...bare, result: both('Résultat.') }, '#%E0%A4%A');
    expect(html).toContain('id="resultat"');
    const looked: string[] = [];
    vi.stubGlobal('document', { getElementById: (id: string) => (looked.push(id), null) });
    expect(() => {
      ProjectPage.scrollToHash('#%E0%A4%A');
    }).not.toThrow();
    expect(looked).toEqual(['%E0%A4%A']);
  });

  it('renders a complete case study: breadcrumb, header, facts, figure, table of contents and choices', () => {
    vi.stubEnv('DEV', false);
    const html = render(full);
    expect(html).toMatch(/<li aria-current="page"[^>]*>Complet<\/li>/);
    expect(html).toContain(`#complet · ${fr.projectPage.kind} · 2025`);
    expect(html).toMatch(/<h1[^>]*>Complet<\/h1>/);
    expect(html).toContain('href="https://github.com/someone/Complet"');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain(fr.projects.demo);
    for (const term of [
      fr.projects.facts.role,
      fr.projects.facts.period,
      fr.projects.facts.stack,
    ]) {
      expect(html).toContain(`>${term}</dt>`);
    }
    expect(html).toContain('Rust · Tauri');
    expect(html).toContain(fr.projects.projectStatus.done);
    expect(html).toMatch(
      /<figure[^>]*>.*<figcaption[^>]*>Capture principale\.<\/figcaption><\/figure>/,
    );
    const toc = tocOf(html);
    for (const [id, name] of [
      ['probleme', fr.projectPage.anchors.problem],
      ['choix', fr.projectPage.anchors.choices],
      ['resultat', fr.projectPage.anchors.result],
      ['retenu', fr.projectPage.anchors.lessons],
    ]) {
      expect(toc).toContain(`href="/projets/complet#${id}"`);
      expect(toc).toContain(name);
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain('Choix 1');
    expect(html).toContain('Choix 2');
    expect(html).not.toContain(fr.projects.soon);
  });

  it('leaves unwritten sections out of the table of contents', () => {
    const toc = tocOf(render(partial));
    expect(toc).toContain('#probleme');
    expect(toc).toContain('#retenu');
    expect(toc).not.toContain('#choix');
    expect(toc).not.toContain('#resultat');
    expect(toc).not.toContain(fr.projectPage.anchors.choices);
  });

  it('marks the section named by the hash as current in the table of contents', () => {
    const toc = tocOf(render(full, '#choix'));
    expect(toc).toMatch(/aria-current="location"[^>]*href="\/projets\/complet#choix"/);
    expect(toc.match(/aria-current/g)).toHaveLength(1);
  });

  it('hides the fact row of an empty field and the demo button without a demo', () => {
    vi.stubEnv('DEV', false);
    const html = render({ ...full, role: undefined, period: both(' '), demo: undefined });
    expect(html).not.toContain(`>${fr.projects.facts.role}</dt>`);
    expect(html).not.toContain(`>${fr.projects.facts.period}</dt>`);
    expect(html).toContain(`>${fr.projects.facts.stack}</dt>`);
    expect(html).not.toContain(fr.projects.demo);
    expect(html).not.toContain(fr.projectPage.kind + ' ·');
  });

  it('renders no figure without an image', () => {
    vi.stubEnv('DEV', false);
    expect(render(partial)).not.toContain('<figure');
  });

  it('links the next project, and loops from the last one to the first', () => {
    const second = { ...partial, slug: 'deuxieme', title: 'Deuxième' };
    const next = (title: string) => new RegExp(`>${fr.projects.next}</span>.*?${title}`);
    expect(render(full, '', [second])).toMatch(next('Deuxième'));
    // Same list (full, second), now on its last project.
    const last = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/projets/deuxieme']}>
        <Routes>
          <Route path="/projets/:slug" element={<ProjectPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(last).toMatch(/href="\/projets\/complet"/);
    expect(last).toMatch(next('Complet'));
    expect(last).toContain('href="/contact"');
    expect(last).toContain(fr.projectPage.send);
  });

  it('shows no next project when the list has only this one', () => {
    expect(render(full)).not.toContain(fr.projects.next);
  });

  it('moves focus to the section a table of contents link leads to', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    data.projects.splice(0, data.projects.length, full);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/projets/complet']}>
          <Routes>
            <Route path="/projets/:slug" element={<ProjectPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await Promise.resolve();
    });
    const link = container.querySelector<HTMLAnchorElement>(
      `nav[aria-label="${fr.projectPage.toc}"] a[href$="#resultat"]`,
    );
    link?.focus();
    await act(async () => {
      link?.click();
      await Promise.resolve();
    });
    expect(document.activeElement?.id).toBe('resultat');
    expect(document.activeElement?.tagName).toBe('SECTION');
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('jumps again and refocuses the section when the current link is clicked again', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    data.projects.splice(0, data.projects.length, full);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/projets/complet#choix']}>
          <Routes>
            <Route path="/projets/:slug" element={<ProjectPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await Promise.resolve();
    });
    const section = container.querySelector<HTMLElement>('#choix');
    const link = container.querySelector<HTMLAnchorElement>(
      `nav[aria-label="${fr.projectPage.toc}"] a[href$="#choix"]`,
    );
    expect(link?.getAttribute('aria-current')).toBe('location');
    // The reader scrolled on and is back on the link: the section has lost focus.
    const scrollIntoView = vi.fn();
    if (section) section.scrollIntoView = scrollIntoView;
    link?.focus();
    await act(async () => {
      link?.click();
      await Promise.resolve();
    });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(section);
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('keeps a section visible once it was the target, when another link is followed', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    // Motion allowed, an observer that never fires, and every section below the screen.
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const below = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ top: 10_000 } as DOMRect);
    data.projects.splice(0, data.projects.length, full);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/projets/complet']}>
          <Routes>
            <Route path="/projets/:slug" element={<ProjectPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await Promise.resolve();
    });
    const section = (id: string) => container.querySelector<HTMLElement>(`#${id}`);
    const follow = async (id: string) => {
      await act(async () => {
        container
          .querySelector<HTMLAnchorElement>(
            `nav[aria-label="${fr.projectPage.toc}"] a[href$="#${id}"]`,
          )
          ?.click();
        await Promise.resolve();
      });
    };
    expect(section('resultat')?.dataset.reveal).toBe('hidden');

    await follow('resultat');
    expect(section('resultat')?.style.opacity).toBe('');
    await follow('probleme');
    // Still below the screen, but already seen: no second fade.
    expect(section('resultat')?.dataset.reveal).toBeUndefined();
    expect(section('resultat')?.style.opacity).toBe('');
    // A section never reached still waits for its reveal.
    expect(section('retenu')?.dataset.reveal).toBe('hidden');

    act(() => {
      root.unmount();
    });
    container.remove();
    below.mockRestore();
  });
});
