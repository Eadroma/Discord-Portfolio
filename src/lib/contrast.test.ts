/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { languageColor } from './languageColors';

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
    for (const name of ['online-text', 'idle-text', 'destructive-text']) {
      it(`--${name} reaches 4.5:1 on --card in ${theme}`, () => {
        expect(contrast(themed(body, name), themed(body, 'card'))).toBeGreaterThanOrEqual(4.5);
      });
    }
    it(`--online-text reaches 4.5:1 on --secondary in ${theme}`, () => {
      expect(
        contrast(themed(body, 'online-text'), themed(body, 'secondary')),
      ).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('--destructive-text reaches 4.5:1 on --secondary in light', () => {
    expect(
      contrast(token(light, 'destructive-text'), token(light, 'secondary')),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

describe('language dot ring (LanguageDot.tsx)', () => {
  // The ring token, read from the component so the test follows it.
  const component = readFileSync(new URL('../components/LanguageDot.tsx', import.meta.url), 'utf8');
  const ring = /\bring-(?!inset\b)([a-z-]+)/.exec(component)?.[1];

  it('uses a token ring', () => {
    expect(ring).toBeDefined();
  });

  // Non-text contrast (WCAG 1.4.11): the ring outlines even #f1e05a, which never reaches 3:1 on white.
  for (const [theme, body] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    it(`reaches 3:1 on --card in ${theme}`, () => {
      expect(contrast(themed(body, ring ?? ''), themed(body, 'card'))).toBeGreaterThanOrEqual(3);
    });
  }
});

// Same math as the browser's color-mix(in srgb, a p%, b), rounded per channel.
function mix(a: string, b: string, p: number): string {
  return `#${[1, 3, 5]
    .map((i) => {
      const [x, y] = [a, b].map((hex) => parseInt(hex.slice(i, i + 2), 16));
      return Math.round(x * p + y * (1 - p))
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
}

describe('toast text colors (Sonner richColors)', () => {
  // Texts in light come from the Toaster style in App.tsx; backgrounds and dark texts are Sonner 2 defaults, as Chromium renders them.
  const pairs = [
    ['light error', mix(token(light, 'destructive'), token(light, 'foreground'), 0.8), '#fff0f0'],
    ['light success', token(light, 'online-text'), '#ecfdf3'],
    ['dark error', '#ff9ea1', '#2d0607'],
    ['dark success', '#59f3a6', '#001f0f'],
  ] as const;

  for (const [name, text, background] of pairs) {
    it(`${name} reaches 4.5:1`, () => {
      expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('project header (Project.tsx)', () => {
  // The lighter stop of the gradient is color-mix(in srgb, <language color> 45%, #000) under white text.
  for (const name of ['JavaScript', 'React', 'Shell', 'Tauri']) {
    it(`white reaches 4.5:1 on ${name}`, () => {
      expect(contrast('#ffffff', mix(languageColor(name), '#000000', 0.45))).toBeGreaterThanOrEqual(
        4.5,
      );
    });
  }

  // Every color of languageColors.ts, read from disk since the map is not exported.
  const source = readFileSync(new URL('./languageColors.ts', import.meta.url), 'utf8');
  const colors = [...source.matchAll(/'(#[0-9a-f]{6})'/gi)].map((m) => m[1]);

  it('white at 85% reaches 4.5:1 on every language color', () => {
    expect(colors.length).toBeGreaterThan(30);
    for (const color of colors) {
      const stop = mix(color, '#000000', 0.45);
      expect(contrast(mix('#ffffff', stop, 0.85), stop), color).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('white reaches 4.5:1 even on the lightest possible color', () => {
    expect(contrast('#ffffff', mix('#ffffff', '#000000', 0.45))).toBeGreaterThanOrEqual(4.5);
  });
});
