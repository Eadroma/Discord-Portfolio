import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { loadServerEnv } from './vite.config';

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
