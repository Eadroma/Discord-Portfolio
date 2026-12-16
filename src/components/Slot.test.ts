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

  it('treats NaN as empty', () => {
    expect(isFilled(NaN)).toBe(false);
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

  it('checks both languages of value, whatever children shows', () => {
    vi.stubEnv('DEV', false);
    const value = { en: 'Lead', fr: '' };
    expect(render({ label: 'todo', value, children: value.en })).toBe('');
    expect(render({ label: 'todo', value, children: value.fr })).toBe('');
    expect(
      render({ label: 'todo', value: { en: 'Lead', fr: 'Responsable' }, children: 'Lead' }),
    ).toBe('Lead');
  });

  it('counts any element as filled, even around an empty value', () => {
    vi.stubEnv('DEV', false);
    const empty = createElement('strong', null, '');
    expect(render({ label: 'todo', children: empty })).toBe('<strong></strong>');
    expect(render({ label: 'todo', value: '', children: empty })).toBe('');
  });

  it('refuses a Localized as children at the type level', () => {
    // @ts-expect-error a { en, fr } object is not a ReactNode
    const props: Parameters<typeof Slot>[0] = { label: 'todo', children: { en: 'a', fr: 'b' } };
    expect(props.label).toBe('todo');
  });

  it('lets a passed value decide alone, even undefined or null', () => {
    vi.stubEnv('DEV', false);
    const strong = createElement('strong');
    expect(render({ label: 'x', value: undefined, children: strong })).toBe('');
    expect(render({ label: 'x', value: null, children: strong })).toBe('');
    expect(render({ label: 'x', children: strong })).toBe('<strong></strong>');
  });
});
