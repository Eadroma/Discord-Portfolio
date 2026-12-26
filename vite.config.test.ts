import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assetsInlineLimit, loadServerEnv, vercelHeaders } from './vite.config';

const dir = mkdtempSync(path.join(tmpdir(), 'env-'));

afterEach(() => {
  delete process.env.DISCORD_WEBHOOK_URL;
  delete (globalThis as { shellEnv?: unknown }).shellEnv;
});

it('reads an edited .env again when Vite restarts', () => {
  writeFileSync(path.join(dir, '.env'), 'DISCORD_WEBHOOK_URL=\n');
  loadServerEnv('development', dir);
  expect(process.env.DISCORD_WEBHOOK_URL).toBe('');

  writeFileSync(path.join(dir, '.env'), 'DISCORD_WEBHOOK_URL=https://discord.test/webhook\n');
  loadServerEnv('development', dir);
  expect(process.env.DISCORD_WEBHOOK_URL).toBe('https://discord.test/webhook');

  rmSync(dir, { recursive: true });
});

it('never inlines a font as a data: URL (CSP font-src self)', () => {
  expect(assetsInlineLimit('/x/jetbrains-mono-cyrillic-ext-wght-normal.woff2')).toBe(false);
  expect(assetsInlineLimit('/x/figtree-latin.woff')).toBe(false);
  expect(assetsInlineLimit('/x/logo.svg')).toBeUndefined();
});

describe('vercelHeaders (vercel.json headers under vite preview)', () => {
  const rules = [
    { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'immutable' }] },
    { source: '/(.*)', headers: [{ key: 'Content-Security-Policy', value: "default-src 'self'" }] },
  ];

  it('gives every matching rule, in file order', () => {
    expect(vercelHeaders(rules, '/assets/x.js')).toEqual({
      'Cache-Control': 'immutable',
      'Content-Security-Policy': "default-src 'self'",
    });
    expect(vercelHeaders(rules, '/contact')).toEqual({
      'Content-Security-Policy': "default-src 'self'",
    });
  });

  it('lets a later rule replace the value of a key', () => {
    const override = [
      ...rules,
      { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ];
    expect(vercelHeaders(override, '/assets/x.js')['Cache-Control']).toBe('no-store');
  });

  it('reads a dot as a dot, not as any character', () => {
    const favicon = [{ source: '/favicon.ico', headers: [{ key: 'X-Test', value: '1' }] }];
    expect(vercelHeaders(favicon, '/favicon.ico')).toEqual({ 'X-Test': '1' });
    expect(vercelHeaders(favicon, '/faviconXico')).toEqual({});
  });

  it('throws on a source syntax it does not read', () => {
    for (const source of ['/projets/:slug', '/assets/*', '/(a|b)', 'assets/(.*)'])
      expect(() => vercelHeaders([{ source, headers: [] }], '/x')).toThrow(source);
  });
});
