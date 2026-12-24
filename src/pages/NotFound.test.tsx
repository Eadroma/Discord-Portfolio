// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import { profile } from '@/content/profile';
import NotFound from './NotFound';
import ProjectPage from './Project';

function render(language: 'en' | 'fr') {
  void i18n.changeLanguage(language);
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/nowhere']}>
      <NotFound />
    </MemoryRouter>,
  );
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body;
}

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'fr',
    resources: { en: { translation: en }, fr: { translation: fr } },
  });
});

describe('NotFound', () => {
  it('renders the design F texts with a single h1', () => {
    const body = render('fr');
    expect(body.querySelector('.font-mono')?.textContent).toBe('#salon-introuvable');
    const headings = body.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe('Ce salon n’existe pas');
    expect(body.textContent).toContain(
      'Le lien est peut-être ancien, ou il manque une lettre. Le profil et les projets sont toujours là.',
    );
  });

  it('links back to the profile and to the contact page with 44 px targets', () => {
    const links = [...render('fr').querySelectorAll('a')];
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Retour au profil', '/'],
      ['Envoyer un message', '/contact'],
    ]);
    expect(links[0]?.className).toMatch(/\bbg-primary\b/);
    expect(links[1]?.className).toMatch(/\bbg-secondary\b/);
    for (const link of links) {
      expect(link.className).toMatch(/\bmin-h-11\b/);
      // The ring sits off the button so it stays visible on bg-primary.
      expect(link.className).toMatch(/\bfocus-visible:ring-offset-2\b/);
      expect(link.className).toMatch(/\bfocus-visible:ring-offset-background\b/);
    }
  });

  it('has English texts', () => {
    const body = render('en');
    expect(body.querySelector('h1')?.textContent).toBe("This channel doesn't exist");
    expect([...body.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Back to the profile',
      'Send a message',
    ]);
  });
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  document.body.innerHTML = '';
});

/** Mounts the routes at `path`, like App does, so React can hoist the meta into <head>. */
function mount(path: string) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<main id="home" />} />
          <Route path="/projets/:slug" element={<ProjectPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </MemoryRouter>,
    );
  });
  return container;
}

const robots = () => document.head.querySelectorAll('meta[name="robots"]');

describe('NotFound noindex (#159)', () => {
  it('puts a robots noindex meta in <head> while mounted, and removes it on unmount', () => {
    mount('/nowhere');
    expect(robots()).toHaveLength(1);
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex',
    );
    act(() => {
      root?.unmount();
    });
    root = null;
    expect(robots()).toHaveLength(0);
  });

  it('also marks an unknown project slug', () => {
    mount('/projets/nexiste-pas');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex',
    );
  });

  it('drops the meta after going back to the profile', () => {
    const container = mount('/nowhere');
    expect(robots()).toHaveLength(1);
    const back = container.querySelector('a[href="/"]');
    if (!back) throw new Error('no back link');
    act(() => {
      back.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(container.querySelector('#home')).not.toBeNull();
    expect(robots()).toHaveLength(0);
  });

  it('leaves other pages indexable', () => {
    mount('/');
    expect(robots()).toHaveLength(0);
    act(() => {
      root?.unmount();
    });
    const first = profile.projects?.at(0);
    if (!first) throw new Error('no project in profile.json');
    mount(`/projets/${first.slug}`);
    expect(document.querySelector('h1')?.textContent).toBe(first.title);
    expect(robots()).toHaveLength(0);
  });
});
