import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { profile } from '@/content/profile';
import PersonalCard from './PersonalCard';

// No i18n init: t() returns the key, enough to find a label.
const render = () =>
  renderToStaticMarkup(createElement(MemoryRouter, null, createElement(PersonalCard)));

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
