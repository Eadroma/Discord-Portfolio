// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import NotFound from './NotFound';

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
