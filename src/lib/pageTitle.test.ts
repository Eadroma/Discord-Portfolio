import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import { profile } from '@/content/profile';
import { pageTitle } from './pageTitle';

const i18n = i18next.createInstance();
await i18n.init({
  resources: { en: { translation: en }, fr: { translation: fr } },
  lng: 'fr',
  interpolation: { escapeValue: false },
});
const title = (path: string) => pageTitle(path, i18n.t, 'fr');
const project = profile.projects?.[0];

describe('pageTitle', () => {
  it('names each route in the current language', () => {
    expect(title('/')).toBe(`${profile.name} · ${profile.jobTitle.fr}`);
    expect(title('/auth/discord/callback')).toBe(title('/'));
    expect(title('/contact')).toBe(`Contact · ${profile.name}`);
    expect(title('/admin')).toBe(`Administration · ${profile.name}`);
    expect(title('/nulle-part')).toBe(`Page introuvable · ${profile.name}`);
  });

  it('uses the project title, or not found for an unknown slug', () => {
    if (project)
      expect(title(`/projets/${project.slug}`)).toBe(`${project.title} · ${profile.name}`);
    expect(title('/projets/inconnu')).toBe(`Page introuvable · ${profile.name}`);
  });
});
