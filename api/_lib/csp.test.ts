import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

interface VercelConfig {
  headers: { headers: { key: string; value: string }[] }[];
}

const csp =
  (JSON.parse(read('vercel.json')) as VercelConfig).headers
    .flatMap((rule) => rule.headers)
    .find((header) => header.key === 'Content-Security-Policy')?.value ?? '';
const scriptSrc =
  csp
    .split(';')
    .map((directive) => directive.trim().split(/\s+/))
    .find(([name]) => name === 'script-src')
    ?.slice(1) ?? [];

// Bodies of every <script> without a src attribute, whatever its other attributes.
const inlineScripts = [...read('index.html').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes))
  .map(([, , body]) => body);

describe('Content-Security-Policy', () => {
  it('finds the inline scripts of index.html', () => {
    // index.html has the theme bootstrap today: zero matches means the matcher broke, not that all is fine.
    expect(inlineScripts.length).toBeGreaterThan(0);
  });

  it('allows each inline script of index.html by its hash', () => {
    for (const script of inlineScripts) {
      // Editing a script without updating its hash in vercel.json blocks it in production.
      const hash = createHash('sha256').update(script).digest('base64');
      expect(scriptSrc).toContain(`'sha256-${hash}'`);
    }
  });

  it('never allows unsafe-inline scripts', () => {
    expect(scriptSrc.length).toBeGreaterThan(0);
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });
});

it('gives api/contact.ts a maxDuration of 15 s', () => {
  const config = JSON.parse(read('vercel.json')) as {
    functions?: Record<string, { maxDuration?: number }>;
  };
  expect(config.functions?.['api/contact.ts']?.maxDuration).toBe(15);
});
