import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { profile } from '@/content/profile';
import ExperienceCard from './ExperienceCard';

// profile.json has no experience stack yet: these cards show the empty case.
const render = () => renderToStaticMarkup(createElement(ExperienceCard));

describe('ExperienceCard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('leaves out the empty stack wrapper in production', () => {
    expect(profile.experiences.some((e) => 'stack' in e)).toBe(false);
    vi.stubEnv('DEV', false);
    expect(render()).not.toContain('<div></div>');
  });

  it('keeps the stack hint in development', () => {
    vi.stubEnv('DEV', true);
    expect(render()).toContain('<div><span');
  });
});
