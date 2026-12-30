import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../.github/scripts/changelog-update_test.sh', import.meta.url),
);

// Les cas sont dans le script bash, le même dans tous les dépôts. Il lui faut bash, git et jq.
it('changelog-update.sh : tous les cas du script de test', { timeout: 120_000 }, () => {
  const { status, stdout, stderr } = spawnSync('bash', [SCRIPT], { encoding: 'utf8' });
  expect(stdout + stderr).toMatch(/changelog-update\.sh : \d+ cas OK/);
  expect(status).toBe(0);
});
