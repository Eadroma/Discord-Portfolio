import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { profile } from '@/content/profile';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import PersonalCard from './PersonalCard';

// No i18n init: t() returns the key, enough to find a label; localize() falls back to English.
const render = () =>
  renderToStaticMarkup(createElement(MemoryRouter, null, createElement(PersonalCard)));

const saved = structuredClone({
  status: profile.status,
  socials: profile.socials,
});
afterEach(() => {
  profile.status = saved.status;
  profile.socials = structuredClone(saved.socials);
});

describe('PersonalCard status bubble', () => {
  it('is absent without a status, or with a blank one', () => {
    delete profile.status;
    expect(render()).not.toContain('profileHeader.statusLabel');
    profile.status = { en: '  ', fr: '' };
    expect(render()).not.toContain('profileHeader.statusLabel');
    profile.status = { en: '', fr: '' };
    expect(render()).not.toContain('profileHeader.statusLabel');
    profile.status = { en: ' \n\t ', fr: '   ' };
    expect(render()).not.toContain('profileHeader.statusLabel');
  });

  it('starts a written status with a screen-reader-only "Status:" label', () => {
    profile.status = { en: 'Open to offers', fr: 'Ouvert aux propositions' };
    expect(render()).toMatch(
      /<p [^>]*><span class="sr-only">profileHeader\.statusLabel <\/span>Open to offers<\/p>/,
    );
    expect(en.profileHeader.statusLabel).toBe('Status:');
    expect(fr.profileHeader.statusLabel).toBe('Statut :');
  });

  it('renders a long status whole, never truncated', () => {
    const text = 'Open to frontend roles in Marseille or remote. '.repeat(3).slice(0, 120);
    expect(text).toHaveLength(120);
    profile.status = { en: text, fr: text };
    const html = render();
    expect(html).toContain('profileHeader.statusLabel');
    expect(html).toContain(text.trim());
    expect(html).not.toMatch(/<p[^>]*(truncate|line-clamp)/);
  });
});

describe('PersonalCard actions', () => {
  it('links the message button to /contact as the only primary one', () => {
    const html = render();
    expect(html).toMatch(/<a [^>]*bg-primary [^>]*href="\/contact"/);
    expect(html.match(/bg-primary /g)).toHaveLength(1);
  });

  it('has no GitHub button without a GitHub username', () => {
    profile.socials.github = 'octocat';
    expect(render()).toContain('href="https://github.com/octocat"');
    profile.socials.github = '';
    expect(render()).not.toContain('github.com');
    expect(render()).not.toContain('profileHeader.githubName');
  });

  it('has no LinkedIn button without a LinkedIn URL', () => {
    profile.socials.linkedin = '';
    expect(render()).not.toContain('profileHeader.linkedinName');
  });
});
