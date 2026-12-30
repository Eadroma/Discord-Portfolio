import { describe, expect, it } from 'vitest';
import type { Project } from '../content/types';
import { hasCaseStudy, hasWrittenStudy } from './projects';

const bare: Project = {
  slug: 'demo',
  repo: 'demo',
  title: 'Demo',
  summary: { en: 'A demo', fr: 'Une démo' },
  stack: ['React'],
  role: { en: 'Solo', fr: 'Solo' },
  projectStatus: 'done',
};
const text = { en: 'x', fr: 'x' };

describe('hasCaseStudy', () => {
  it('is false when only the facts are filled', () => {
    expect(hasCaseStudy(bare)).toBe(false);
  });

  it('counts empty lists as nothing written', () => {
    expect(hasCaseStudy({ ...bare, choices: [], images: [] })).toBe(false);
  });

  it('is true as soon as one section is filled', () => {
    for (const extra of [
      { problem: text },
      { result: text },
      { lessons: text },
      { choices: [{ title: text, text }] },
      { images: [{ src: '/projects/demo.webp', alt: text }] },
    ]) {
      expect(hasCaseStudy({ ...bare, ...extra })).toBe(true);
    }
  });
});

describe('hasWrittenStudy', () => {
  const image = { src: '/projects/demo.webp', alt: text };

  it('is false for the facts alone or a single cover image', () => {
    expect(hasWrittenStudy(bare)).toBe(false);
    expect(hasWrittenStudy({ ...bare, images: [image] })).toBe(false);
  });

  it('is true for a written section or a gallery beyond the cover', () => {
    for (const extra of [
      { problem: text },
      { result: text },
      { lessons: text },
      { choices: [{ title: text, text }] },
      { images: [image, image] },
    ]) {
      expect(hasWrittenStudy({ ...bare, ...extra })).toBe(true);
    }
  });
});
