// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { profile } from '@/content/profile';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import AboutPanel, { VISIBLE_ROLES } from './AboutPanel';

const saved = structuredClone({
  years: profile.yearsOfExperience,
  experiences: profile.experiences,
  skills: profile.skills,
  description: profile.description,
  email: profile.email,
  phone: profile.phone,
});

let container: HTMLDivElement;
let root: Root;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'fr',
    resources: { fr: { translation: fr }, en: { translation: en } },
  });
});

beforeEach(async () => {
  await i18n.changeLanguage('fr');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  profile.yearsOfExperience = saved.years;
  profile.experiences = structuredClone(saved.experiences);
  profile.skills = structuredClone(saved.skills);
  profile.description = saved.description;
  profile.email = saved.email;
  profile.phone = saved.phone;
});

const render = () => {
  act(() => {
    root.render(<AboutPanel />);
  });
  return container;
};

const job = (startDate: string) => ({
  company: 'Acme',
  position: { en: 'Dev', fr: 'Dév' },
  startDate,
  endDate: null,
});

/** The text under a section label, or undefined without that section. */
const section = (labelText: string) =>
  [...container.querySelectorAll('section')].find(
    (s) => s.querySelector('h2')?.textContent === labelText,
  );

describe('AboutPanel', () => {
  it('is a landmark named About, with an uppercase text-xs label per section', () => {
    render();
    const aside = container.querySelector('aside');
    expect(aside?.getAttribute('aria-label')).toBe('À propos');
    for (const h2 of container.querySelectorAll('h2')) {
      expect(h2.className).toContain('text-xs');
      expect(h2.className).toContain('uppercase');
    }
  });

  it('dates "Member since" from the earliest job, in UTC', () => {
    // Not the first in the list: the earliest one counts. UTC midnight on the 1st stays March everywhere.
    profile.experiences = [job('2022-11-01'), job('2020-03-01'), job('2021-04-01')];
    delete profile.yearsOfExperience;
    render();
    expect(section('Membre depuis')?.querySelector('p')?.textContent).toBe('mars 2020');
  });

  it('adds the years in the trade, with their plural', () => {
    profile.experiences = [job('2020-03-01')];
    profile.yearsOfExperience = 1;
    render();
    expect(section('Membre depuis')?.textContent).toContain('mars 2020 · 1 an de métier');
    profile.yearsOfExperience = 6;
    render();
    expect(section('Membre depuis')?.textContent).toContain('mars 2020 · 6 ans de métier');
    expect(en.aboutPanel.years_one).toBe('{{count}} year in the trade');
    expect(en.aboutPanel.years_other).toBe('{{count}} years in the trade');
  });

  it('leaves the years out when absent, 0 or null', () => {
    profile.experiences = [job('2020-03-01')];
    delete profile.yearsOfExperience;
    render();
    expect(section('Membre depuis')?.textContent).not.toContain('métier');
    profile.yearsOfExperience = 0;
    render();
    expect(section('Membre depuis')?.textContent).not.toContain('métier');
    // The admin can save null; the type does not allow it.
    (profile as { yearsOfExperience?: number | null }).yearsOfExperience = null;
    render();
    expect(section('Membre depuis')?.textContent).not.toContain('métier');
  });

  it('shows the years alone without any job', () => {
    profile.experiences = [];
    profile.yearsOfExperience = 3;
    render();
    expect(section('Membre depuis')?.querySelector('p')?.textContent).toBe('3 ans de métier');
  });

  it('breaks a long word or a pasted URL instead of widening the panel', () => {
    const url = 'https://github.com/Eadroma/un-depot-au-nom-vraiment-tres-long';
    profile.description = { en: `See ${url}`, fr: `Voir ${url}` };
    profile.skills = [{ name: 'Un-nom-de-role-sans-espace-tres-long' }];
    profile.email = 'une.adresse.vraiment.tres.longue@exemple-de-domaine.fr';
    render();
    const description = section('À propos')?.querySelector('p');
    expect(description?.textContent).toContain(url);
    expect(description?.className).toContain('[overflow-wrap:anywhere]');
    expect(container.querySelector('#about-roles li')?.className).toContain(
      '[overflow-wrap:anywhere]',
    );
    expect(section('Me joindre')?.querySelector('a')?.className).toContain('break-all');
    expect(container.querySelector('aside')?.className).toContain('min-w-0');
  });

  it('has no "Member since" line without a job nor years', () => {
    profile.experiences = [];
    delete profile.yearsOfExperience;
    render();
    expect(section('Membre depuis')).toBeUndefined();
  });

  it('shows the first roles, each dot decorative and followed by its name, then a "+N" button', () => {
    profile.skills = Array.from({ length: VISIBLE_ROLES + 3 }, (_, i) => ({
      name: `Role ${String(i)}`,
    }));
    render();
    const items = () => [...container.querySelectorAll('#about-roles li')];
    expect(items()).toHaveLength(VISIBLE_ROLES);
    for (const item of items()) {
      expect(item.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
      expect(item.textContent).toMatch(/^Role \d+$/);
    }
    const button = container.querySelector<HTMLButtonElement>(
      'button[aria-controls="about-roles"]',
    );
    expect(button?.textContent).toBe('+3');
    // WCAG 2.5.3: the name starts with the visible text.
    expect(button?.getAttribute('aria-label')).toBe('+3 : voir les 3 autres rôles');
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect(button?.className).toContain('min-h-11');
    button?.focus();
    act(() => {
      button?.click();
    });
    // The button stays (as "Show less"), so the focus stays on it.
    expect(document.activeElement).toBe(button);
    expect(items()).toHaveLength(VISIBLE_ROLES + 3);
    expect(button?.getAttribute('aria-expanded')).toBe('true');
    expect(button?.textContent).toBe('Voir moins');
    expect(button?.hasAttribute('aria-label')).toBe(false);
  });

  it('shows "+1" in the singular with 9 roles', () => {
    profile.skills = Array.from({ length: VISIBLE_ROLES + 1 }, (_, i) => ({
      name: `Role ${String(i)}`,
    }));
    render();
    const button = container.querySelector('button[aria-controls="about-roles"]');
    expect(container.querySelectorAll('#about-roles li')).toHaveLength(VISIBLE_ROLES);
    expect(button?.textContent).toBe('+1');
    expect(button?.getAttribute('aria-label')).toBe('+1 : voir l’autre rôle');
  });

  it('names the button with its visible text first, in English too', async () => {
    await i18n.changeLanguage('en');
    profile.skills = Array.from({ length: VISIBLE_ROLES + 1 }, (_, i) => ({
      name: `Role ${String(i)}`,
    }));
    render();
    const button = container.querySelector('button[aria-controls="about-roles"]');
    expect(button?.textContent).toBe('+1');
    expect(button?.getAttribute('aria-label')).toBe('+1: show 1 more role');
    profile.skills = Array.from({ length: VISIBLE_ROLES + 3 }, (_, i) => ({
      name: `Role ${String(i)}`,
    }));
    render();
    expect(button?.getAttribute('aria-label')).toBe('+3: show 3 more roles');
  });

  it('has no button with exactly 8 roles', () => {
    expect(VISIBLE_ROLES).toBe(8);
    profile.skills = Array.from({ length: VISIBLE_ROLES }, (_, i) => ({
      name: `Role ${String(i)}`,
    }));
    render();
    expect(container.querySelectorAll('#about-roles li')).toHaveLength(VISIBLE_ROLES);
    expect(container.querySelector('button')).toBeNull();
  });

  it('links the e-mail and phone with mailto: and tel:, 44 px tall', () => {
    profile.email = 'me@example.com';
    profile.phone = '+33 6 12 34 56 78';
    render();
    const links = [...(section('Me joindre')?.querySelectorAll('a') ?? [])];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'mailto:me@example.com',
      'tel:+33612345678',
    ]);
    expect(links.map((a) => a.textContent)).toEqual(['me@example.com', '+33 6 12 34 56 78']);
    for (const a of links) expect(a.className).toContain('min-h-11');
  });
});
