import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('Content-Security-Policy', () => {
  it('allows the inline theme script of index.html by its hash', () => {
    // Editing that script without updating the hash in vercel.json blocks it in production.
    const script = /<script>([\s\S]*?)<\/script>/.exec(read('index.html'))?.[1] ?? '';
    const hash = createHash('sha256').update(script).digest('base64');
    expect(read('vercel.json')).toContain(`'sha256-${hash}'`);
  });
});
