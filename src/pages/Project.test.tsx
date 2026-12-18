import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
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

function render(project: Project, hash = '') {
  data.projects.splice(0, data.projects.length, project);
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[`/projets/${project.slug}${hash}`]}>
      <Routes>
        <Route path="/projets/:slug" element={<ProjectPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const bare: Project = { slug: 'test', repo: 'Test', title: 'Test', summary: both(''), stack: [] };

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'fr', resources: { fr: { translation: fr } } });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ProjectPage', () => {
  it('renders written sections with anchors that clear the bar on mobile', () => {
    const html = render({ ...bare, problem: both('Le problème réel.'), lessons: both('Leçon.') });
    expect(html).toMatch(/id="probleme" class="[^"]*\bscroll-mt-28\b[^"]*\bsm:scroll-mt-20\b/);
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
    expect(html).toMatch(/<div class="flex min-w-0 flex-col gap-7"><p/);
  });

  it('scrolls to the section named by the hash, and ignores an empty or unknown one', () => {
    const scrolled: string[] = [];
    vi.stubGlobal('document', {
      getElementById: (id: string) =>
        id === 'resultat' || id === 'é' ? { scrollIntoView: () => scrolled.push(id) } : null,
    });
    ProjectPage.scrollToHash('#resultat');
    ProjectPage.scrollToHash('#%C3%A9');
    ProjectPage.scrollToHash('#absent');
    ProjectPage.scrollToHash('#');
    ProjectPage.scrollToHash('');
    vi.unstubAllGlobals();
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
    vi.unstubAllGlobals();
    expect(looked).toEqual(['%E0%A4%A']);
  });
});
