import { beforeAll, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from '@/locales/fr.json';
import AdminNav from './AdminNav';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'fr', resources: { fr: { translation: fr } } });
});

function render(paths: string[]) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <AdminNav
        hasErrorsUnder={(prefix) => paths.some((p) => p.startsWith(prefix))}
        onLogout={() => undefined}
      />
    </MemoryRouter>,
  );
}

/** The nav's links, each with its text, in order. */
const links = (html: string) =>
  [...html.matchAll(/<a [^>]*href="#([a-z-]+)"[^>]*>(.*?)<\/a>/g)].map(([, id, body]) => ({
    id,
    badge: body.includes('À corriger'),
  }));

describe('AdminNav', () => {
  it('links every form section in order, the first one current', () => {
    const html = render([]);
    expect(links(html).map((l) => l.id)).toEqual([
      'admin-profile',
      'admin-contact',
      'admin-theme',
      'admin-skills',
      'admin-experiences',
      'admin-projects',
    ]);
    expect(html.match(/aria-current="location"/g)).toHaveLength(1);
    expect(html).toMatch(/<a [^>]*href="#admin-profile"[^>]*aria-current="location"/);
    expect(html).not.toContain('À corriger');
  });

  it('puts the badge on the section that holds the error', () => {
    const badged = (paths: string[]) =>
      links(render(paths))
        .filter((l) => l.badge)
        .map((l) => l.id);
    expect(badged(['socials.github'])).toEqual(['admin-contact']);
    expect(badged(['jobTitle.fr'])).toEqual(['admin-profile']);
    expect(badged(['experiences.1.endDate', 'theme.accent'])).toEqual([
      'admin-theme',
      'admin-experiences',
    ]);
    expect(badged(['projects.0.slug'])).toEqual(['admin-projects']);
  });

  it('ends with the portfolio link and sign-out, 44 px high', () => {
    const html = render([]);
    expect(html).toMatch(/<a class="[^"]*min-h-11[^"]*" href="\/"[^>]*>Voir le portfolio<\/a>/);
    expect(html).toMatch(/<button [^>]*min-h-11[^>]*>Se déconnecter<\/button>/);
  });
});
