import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { profile } from '@/content/profile';
import PersonalCard from './PersonalCard';

// No i18n init: t() returns the key, enough to find the presence label.
const render = (presence?: 'online' | 'idle') =>
  renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(PersonalCard, { presence })),
  );

describe('PersonalCard presence', () => {
  it('shows neither dot nor bubble without a real status', () => {
    const html = render();
    expect(html).not.toContain('bg-online');
    expect(html).not.toContain('bg-idle');
    expect(html).not.toContain('profileHeader.online');
    expect(html).not.toContain('profileHeader.statusSlot');
  });

  it('shows the dot and the bubble for a real status', () => {
    const html = render('idle');
    expect(html.match(/bg-idle/g)).toHaveLength(2);
    expect(html).toContain('profileHeader.idle');
    expect(html).not.toContain('profileHeader.online');
  });
});

describe('PersonalCard online ring', () => {
  it('appears only with a real online status', () => {
    expect(render('online')).toContain('data-ring');
    expect(render('idle')).not.toContain('data-ring');
    expect(render()).not.toContain('data-ring');
  });
});

describe('PersonalCard years of experience', () => {
  const saved = profile.yearsOfExperience;
  afterEach(() => {
    profile.yearsOfExperience = saved;
  });

  it('shows nothing but the slot when absent', () => {
    delete profile.yearsOfExperience;
    expect(render()).not.toContain('personalCard.years');
  });

  it('shows the badge when written', () => {
    profile.yearsOfExperience = 5;
    expect(render()).toContain('personalCard.years');
  });
});
