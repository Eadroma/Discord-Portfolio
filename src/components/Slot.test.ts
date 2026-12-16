import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Slot from './Slot';

const { isFilled } = Slot;

describe('Slot.isFilled', () => {
  it('treats missing and blank values as empty', () => {
    expect(isFilled(undefined)).toBe(false);
    expect(isFilled(null)).toBe(false);
    expect(isFilled('')).toBe(false);
    expect(isFilled('   ')).toBe(false);
    expect(isFilled(false)).toBe(false);
  });

  it('checks every language of a Localized', () => {
    expect(isFilled({ en: '', fr: '' })).toBe(false);
    expect(isFilled({ en: 'Lead', fr: '' })).toBe(false);
    expect(isFilled({ en: 'Lead', fr: 'Responsable' })).toBe(true);
  });

  it('needs at least one filled item in an array', () => {
    expect(isFilled([])).toBe(false);
    expect(isFilled(['', null])).toBe(false);
    expect(isFilled(['React'])).toBe(true);
  });

  it('keeps real values, including zero', () => {
    expect(isFilled('React')).toBe(true);
    expect(isFilled(0)).toBe(true);
  });
});

describe('Slot', () => {
  const render = (props: Parameters<typeof Slot>[0]) =>
    renderToStaticMarkup(createElement(Slot, props));

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders its children when filled', () => {
    expect(render({ label: 'todo', children: 'React' })).toBe('React');
  });

  it('shows a dashed hint in development', () => {
    vi.stubEnv('DEV', true);
    expect(render({ label: 'todo' })).toContain('border-dashed');
    expect(render({ label: 'todo', block: true })).toMatch(/^<p .*>todo<\/p>$/);
  });

  it('renders nothing in production', () => {
    vi.stubEnv('DEV', false);
    expect(render({ label: 'todo' })).toBe('');
    expect(render({ label: 'todo', children: '  ' })).toBe('');
  });
});
