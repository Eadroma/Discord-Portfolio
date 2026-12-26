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

describe('headers rules', () => {
  const rules = (
    JSON.parse(read('vercel.json')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
    }
  ).headers;
  const keys = (source: string) =>
    rules.find((rule) => rule.source === source)?.headers.map((header) => header.key);

  it('caches the hashed files of /assets/ for a year, and nothing else', () => {
    // Vite hashes every file name under /assets/; public/ files (icon.png) and index.html keep revalidating.
    const cached = rules.filter((rule) =>
      rule.headers.some((header) => header.key === 'Cache-Control'),
    );
    expect(cached).toEqual([
      {
        source: '/assets/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]);
  });

  it('keeps the security headers on every path, /assets/ included', () => {
    // Vercel applies every matching rule, so /assets/ gets both: the CSP must stay on "/(.*)".
    expect(keys('/(.*)')).toEqual([
      'Content-Security-Policy',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
    ]);
  });
});

describe('SPA rewrite', () => {
  const rewrites = (
    JSON.parse(read('vercel.json')) as { rewrites: { source: string; destination: string }[] }
  ).rewrites;
  // The sources here are plain regex groups, so anchoring them reads them like Vercel does.
  const rewritten = (path: string) =>
    rewrites.some(
      (rule) => rule.destination === '/index.html' && new RegExp(`^${rule.source}$`).test(path),
    );

  it('sends SPA routes to index.html', () => {
    for (const path of ['/', '/contact', '/projets/x', '/admin']) {
      expect(rewritten(path)).toBe(true);
    }
  });

  it('leaves /api/ and /assets/ alone', () => {
    // An old hashed file asked for after a deploy must 404, not get index.html cached immutable for a year.
    for (const path of ['/api/contact', '/assets/index-old.js', '/assets/x.css']) {
      expect(rewritten(path)).toBe(false);
    }
  });
});
