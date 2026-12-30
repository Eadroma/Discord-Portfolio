import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));
const SCRIPT = path('../.github/scripts/changelog-check.sh');
const TEMPLATE = readFileSync(path('../.github/pull_request_template.md'), 'utf8');

const ABSENT = '::error title=Changelog::Section « ## Changelog » absente.';
const EMPTY = '::error title=Changelog::Section « ## Changelog » vide.';
const TOO_LONG = '::error title=Changelog::Section « ## Changelog » trop longue';

let cwd: string;
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'changelog-check-'));
});
afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

function check(body?: string): { status: number | null; output: string } {
  const env = { PATH: process.env.PATH, ...(body === undefined ? {} : { BODY: body }) };
  const { status, stdout, stderr } = spawnSync('bash', [SCRIPT], { cwd, env, encoding: 'utf8' });
  return { status, output: stdout + stderr };
}

function expectFailure(body: string | undefined, message: string): void {
  const { status, output } = check(body);
  expect(output).toContain(message);
  expect(output).toContain('Aucun changement visible');
  expect(status).toBe(1);
}

function expectSuccess(body: string): void {
  expect(check(body)).toEqual({
    status: 0,
    output: expect.stringContaining('valide') as string,
  });
}

describe('changelog-check.sh', () => {
  it.each([
    ['corps non défini', undefined],
    ['corps vide', ''],
    ['autres sections seulement', '## Quoi\nUn correctif.\n\n## Tests\nVerts.'],
    ['autre niveau de titre', '### Changelog\nUn correctif.'],
    ['titre qui commence pareil', '## Changelog technique\nUn correctif.'],
    ['titre dans un bloc de code (4 espaces)', '    ## Changelog\nUn correctif.'],
    // Markdown l'accepterait ; refusé exprès : le message d'erreur dit la forme exacte à écrire.
    ['tabulation après les ##', '##\tChangelog\nUn correctif.'],
    ['espace insécable après le titre', '## Changelog\u00a0\nUn correctif.'],
    ['section entière en commentaire', '<!--\n## Changelog\nUn correctif.\n-->'],
  ])('échoue sans section : %s', (_name, body) => {
    expectFailure(body, ABSENT);
  });

  it.each([
    ['rien après le titre', '## Changelog'],
    ['lignes vides', '## Changelog\n\n  \n\t\n## Tests\nVerts.'],
    ['ponctuation seule', '## Changelog\n-\n\n---'],
    ['modèle non rempli', TEMPLATE],
    ['modèle non rempli, en CRLF', TEMPLATE.replaceAll('\n', '\r\n')],
    [
      'commentaire sur plusieurs lignes',
      '## Changelog\n<!-- aide\n\n## Titre\nsuite -->\n## Tests\nOk',
    ],
    [
      'commentaire multiligne en CRLF',
      '## Changelog\r\n<!-- aide\r\nsuite\r\n-->\r\n## Tests\r\nOk',
    ],
    ['commentaire jamais fermé', '## Changelog\n<!-- aide\nUn correctif.'],
  ])('échoue si la section est vide : %s', (_name, body) => {
    expectFailure(body, EMPTY);
  });

  it.each([
    ['LF', '## Changelog\nAucun changement visible'],
    [
      'CRLF',
      '## Quoi\r\nX\r\n\r\n## Changelog\r\n\r\nAucun changement visible.\r\n\r\n## Tests\r\nY',
    ],
    ['modèle rempli', `${TEMPLATE}\nAucun changement visible.\n`],
    ['texte autour des commentaires', '## Changelog\n<!-- a --> Le bot <!-- b\nc --> répond.'],
    ['« <!-- » cité avant la section', '## Quoi\nGère `<!--`.\n\n## Changelog\nLe bot répond.'],
  ])('accepte une section remplie : %s', (_name, body) => {
    expectSuccess(body);
  });

  it.each(['## changelog', '## CHANGELOG', '  ## Changelog  ', '   ##  ChangeLog\t'])(
    'accepte le titre %j',
    (title) => {
      expectSuccess(`## Quoi\nX\n\n${title}\nLe bot répond.`);
      expectFailure(`${title}\n\n  ## Tests\nVerts.`, EMPTY);
    },
  );

  it('sans section, dit quoi écrire exactement', () => {
    expectFailure('## Changelogs\nX', 'écrivez exactement « ## Changelog » seul sur une ligne');
  });

  // Seul le titre dépend du retrait des \r : ailleurs, ils partent avec les espaces de fin de ligne.
  it('retire le \\r final des lignes (corps en CRLF)', () => {
    expectSuccess('## Changelog\r\nLe bot répond.');
  });

  it.each([
    ['signature', '🤖 Generated with [Claude Code](https://claude.com/claude-code)'],
    ['co-auteur', 'Co-Authored-By: Exemple <exemple@example.com>'],
    ['co-auteur, casse de GitHub', 'Co-authored-by: Exemple <exemple@example.com>'],
  ])("ignore une ligne d'attribution : %s", (_name, line) => {
    expectFailure(`## Changelog\n\n${line}\n`, EMPTY);
    expectFailure(`${TEMPLATE}\n${line}`.replaceAll('\n', '\r\n'), EMPTY);
    expectSuccess(`## Changelog\nLe bot répond.\n\n${line}\n`);
    expectSuccess(`## Changelog\n${'a'.repeat(300)}\n\n${line}\n`);
  });

  it('accepte 300 caractères, accents compris, sans compter le reste du corps', () => {
    const other = 'x'.repeat(400);
    expectSuccess(
      `## Quoi\n${other}\n## Changelog\n<!-- ${other} -->\n${'é'.repeat(300)}\r\n## Tests\n${other}`,
    );
  });

  it('refuse 301 caractères', () => {
    expectFailure(`## Changelog\n${'é'.repeat(301)}`, `${TOO_LONG} : 301 caractères, 300 au plus.`);
    expectFailure(`## Changelog\n${'a'.repeat(150)}\n${'b'.repeat(150)}`, TOO_LONG);
  });

  it("n'exécute ni ne réaffiche le corps de la PR", () => {
    const hostile =
      '$(touch pwned) `touch pwned` "; touch pwned; " ${HOME} \' \\ *\n::error::pirate';
    expectSuccess(`## Changelog\n${hostile}`);
    for (const body of [
      hostile,
      `## Changelog\n${hostile}`,
      `## Changelog\n${hostile.repeat(9)}`,
    ]) {
      expect(check(body).output).not.toMatch(/pirate|touch/);
    }
    expect(existsSync(join(cwd, 'pwned'))).toBe(false);
  });
});
