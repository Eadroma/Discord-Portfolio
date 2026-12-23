import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import en from './en.json';
import fr from './fr.json';

const keys = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [p + k]));

/** i18next plural forms (`years_one`, `years_other`) are one key, `years`, for `t()`. */
const PLURAL = /_(zero|one|two|few|many|other)$/;
const baseKeys = (o: object) => [...new Set(keys(o).map((k) => k.replace(PLURAL, '')))].sort();

const sources = Object.entries(
  import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
);

/**
 * Keys built at run time, by the prefix written in the template (`t(`prefix${x}`)`) and the
 * values `x` can take. Every such template in src must be listed here, and nowhere else does a
 * key count as used without its full name written in the code.
 */
const DYNAMIC: Record<string, string[]> = {
  // mode-toggle.tsx: the theme the button switches to
  'header.CTA.theme.': ['dark', 'light'],
  // githubRepo.tsx: the error state of the repo list
  'github.': ['rateLimit', 'loadError'],
  // AdminNav.tsx: SECTIONS labels
  'admin.sections.': ['profile', 'contact', 'theme', 'skills', 'experiences', 'projects'],
  // ProfileEditor.tsx: the two theme colors
  'admin.fields.': ['primary', 'accent'],
  // Admin.tsx: API error codes (api/admin, api/auth) and the ?error= of the login redirect
  'admin.errors.': [
    'login',
    'forbidden',
    'expired',
    'notConfigured',
    'githubConfig',
    'upstream',
    'remoteInvalid',
    'invalid',
    'unauthenticated',
    'tooLarge',
    'invalidJson',
    'unsupportedMediaType',
  ],
  // Admin.tsx: IssueCode from src/lib/profileSchema.ts
  'admin.issues.': [
    'required',
    'tooLong',
    'tooMany',
    'invalidEmail',
    'invalidUrl',
    'invalidDate',
    'dateOrder',
    'invalidColor',
    'invalidUsername',
    'invalidRepoName',
    'duplicate',
    'invalidType',
    'invalidSlug',
  ],
  // Contact.tsx: SUBJECTS, as a chip label and as the message subject
  'contact.conversation.subject.': [
    'job.label',
    'job.subject',
    'mission.label',
    'mission.subject',
    'hello.label',
    'hello.subject',
  ],
  // Contact.tsx: ContactError from src/lib/contact.ts
  'contact.conversation.errors.': [
    'missingName',
    'missingContact',
    'invalidEmail',
    'missingMessage',
    'tooLong',
  ],
  // Project.tsx: Project.projectStatus values
  'projects.projectStatus.': ['none', 'ongoing', 'done'],
  // Project.tsx: table of contents, one name per written section
  'projectPage.anchors.': ['problem', 'choices', 'result', 'lessons'],
};
const dynamicKeys = Object.entries(DYNAMIC).flatMap(([prefix, rest]) =>
  rest.map((r) => prefix + r),
);

/** Static keys given to t(): every quoted string in its first argument (`t(a ? 'x' : 'y')` too). */
const keysPassedToT = sources.flatMap(([file, code]) =>
  [...code.matchAll(/\bt\(\s*([^,()]*)/g)].flatMap(([, arg = '']) =>
    [...arg.matchAll(/'([^']+)'|"([^"]+)"|`([^`$]+)`/g)].map((m) => ({
      file,
      key: m.slice(1).join(''),
    })),
  ),
);

/** Every full string literal in the code: keys also sit in constants and props, e.g. `key: 'header.navigation.contact'`. */
const literals = new Set(
  sources.flatMap(([, code]) => [...code.matchAll(/(['"`])([\w.-]+)\1/g)].map((m) => m[2])),
);

/**
 * Keys that reach t() through a variable (`t(key)` in Navbar.tsx, `t(box.text)` in Contact.tsx):
 * every dotted literal that starts with a section of the locale files, with the file it sits in.
 */
const sections = new Set(Object.keys(en));
const indirectKeys = sources.flatMap(([file, code]) =>
  [...code.matchAll(/(['"`])([\w-]+(?:\.[\w-]+)+)\1/g)]
    .map((m) => m[2])
    .filter((literal) => sections.has(literal.split('.')[0] ?? ''))
    .map((key) => ({ file, key })),
);

describe('locales', () => {
  it('have the same keys in English and French, plural forms counted once', () => {
    expect(baseKeys(fr)).toEqual(baseKeys(en));
  });

  it('read the source files', () => {
    expect(sources.length).toBeGreaterThan(20);
    expect(keysPassedToT.length).toBeGreaterThan(100);
    expect(indirectKeys).toContainEqual({
      file: '/src/components/Navbar.tsx',
      key: 'header.navigation.contact',
    });
  });

  it.each([
    ['en', en],
    ['fr', fr],
  ] as const)('define in %s every key the code uses', (_, locale) => {
    const defined = new Set(baseKeys(locale));
    const missing = [
      ...[...keysPassedToT, ...indirectKeys].map(({ file, key }) => `${key} (${file})`),
      ...dynamicKeys,
    ].filter((entry) => !defined.has(entry.split(' ')[0] ?? ''));
    expect(missing).toEqual([]);
  });

  it('list every key built at run time', () => {
    const templates = sources.flatMap(([file, code]) =>
      [...code.matchAll(/\bt\(\s*`([^`$]*)\$\{/g)].map(([, prefix]) => ({ file, prefix })),
    );
    expect(templates.length).toBeGreaterThan(0);
    expect(templates.filter(({ prefix }) => !(prefix in DYNAMIC))).toEqual([]);
  });

  it('carry no key the code never uses', () => {
    const used = new Set([...literals, ...dynamicKeys]);
    expect(baseKeys(en).filter((key) => !used.has(key))).toEqual([]);
  });

  it('describe what a repo name may contain', () => {
    expect(en.admin.issues.invalidRepoName).toBe(
      'Letters, digits, dashes, dots and underscores only.',
    );
    expect(fr.admin.issues.invalidRepoName).toBe(
      'Lettres, chiffres, tirets, points et soulignés uniquement.',
    );
  });

  it('tell an empty GitHub answer from a missing GitHub account', () => {
    expect(en.github.noRepositories).toBe('No repositories found');
    expect(en.github.noRepositoriesConfigured).toBe('No GitHub account configured');
    expect(fr.github.noRepositories).toBe('Aucun dépôt trouvé');
    expect(fr.github.noRepositoriesConfigured).toBe('Aucun compte GitHub configuré');
  });

  it('no longer carry the abandoned Discord presence labels', () => {
    for (const locale of [en, fr]) {
      expect(locale.profileHeader).not.toHaveProperty('online');
      expect(locale.profileHeader).not.toHaveProperty('idle');
    }
  });

  it('pluralize durations per language', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ resources: { en: { translation: en }, fr: { translation: fr } }, lng: 'en' });
    expect(i18n.t('experience.duration.years', { count: 1 })).toBe('1 year');
    expect(i18n.t('experience.duration.months', { count: 3 })).toBe('3 months');
    await i18n.changeLanguage('fr');
    expect(i18n.t('experience.duration.years', { count: 2 })).toBe('2 ans');
    expect(i18n.t('experience.duration.years', { count: 1 })).toBe('1 an');
  });
});
