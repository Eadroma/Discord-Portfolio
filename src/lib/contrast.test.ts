/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Read from disk: Vitest stubs CSS imports, even with ?raw.
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

function block(selector: string): string {
  const body = new RegExp(`^${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'm').exec(css)?.[1];
  if (!body) throw new Error(`${selector} block not found in index.css`);
  return body;
}

function token(body: string, name: string): string {
  const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`, 'i').exec(body)?.[1];
  if (!value) throw new Error(`--${name} not found`);
  return value;
}

// WCAG 2 relative luminance and contrast ratio.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = block(':root');
const dark = block('.dark');
// .dark only overrides what changes; anything missing falls back to :root.
const themed = (body: string, name: string) =>
  new RegExp(`--${name}:`).test(body) ? token(body, name) : token(light, name);

describe('status text colors', () => {
  it('matches the WCAG reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  for (const [theme, body] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    for (const name of ['online-text', 'idle-text']) {
      it(`--${name} reaches 4.5:1 on --card in ${theme}`, () => {
        expect(contrast(themed(body, name), themed(body, 'card'))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
