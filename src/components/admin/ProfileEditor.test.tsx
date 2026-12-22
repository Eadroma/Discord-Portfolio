import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { profile } from '@/content/profile';
import { shownIssues, type Issue } from '@/lib/profileSchema';
import ProfileEditor from './ProfileEditor';

describe('ProfileEditor server issues', () => {
  it('shows an issue from a 400 response under its field after a publish attempt', () => {
    // The draft is valid locally (attempted = true), but the server refused the name.
    const server: Issue[] = [{ path: 'name', code: 'tooLong' }];
    const issues = shownIssues(profile, true, server);
    const html = renderToStaticMarkup(
      <ProfileEditor
        draft={profile}
        patch={() => undefined}
        errorAt={(path) => issues.find((i) => i.path === path)?.code}
        hasErrorsUnder={(prefix) => issues.some((i) => i.path.startsWith(prefix))}
      />,
    );
    expect(html).toContain('<p id="name-error" class="text-sm text-destructive-text">tooLong</p>');
  });

  it('shows hidden repos as a comma-separated list, with the first bad name', () => {
    const draft = { ...profile, hiddenRepos: ['dotfiles', 'bad name'] };
    const html = renderToStaticMarkup(
      <ProfileEditor
        draft={draft}
        patch={() => undefined}
        errorAt={(path) => (path === 'hiddenRepos.1' ? 'invalidRepoName' : undefined)}
        hasErrorsUnder={() => false}
      />,
    );
    expect(html).toMatch(/<input[^>]*id="hiddenRepos"[^>]*value="dotfiles, bad name"/);
    expect(html).toContain(
      '<p id="hiddenRepos-error" class="text-sm text-destructive-text">invalidRepoName</p>',
    );
  });
});

describe('ProfileEditor status', () => {
  const render = (status: { en: string; fr: string }) =>
    renderToStaticMarkup(
      <ProfileEditor
        draft={{ ...profile, status }}
        patch={() => undefined}
        errorAt={() => undefined}
        hasErrorsUnder={() => false}
      />,
    );

  it('counts each language against the 120 limit', () => {
    const html = render({ en: 'Open to offers', fr: 'Ouvert' });
    expect(html).toMatch(
      /<p id="status-en-count" class="text-sm tabular-nums text-muted-foreground">adminStatus\.count<\/p>/,
    );
    const input = /<input[^>]*id="status-fr"[^>]*>/.exec(html)?.[0] ?? '';
    expect(input).toContain('aria-describedby="status-fr-count"');
    expect(input).not.toContain('aria-invalid=');
  });

  it('marks 121 characters as too long, with aria-invalid on the field', () => {
    const html = render({ en: 'ok', fr: 'a'.repeat(121) });
    expect(html).toContain(
      '<p id="status-fr-count" class="text-sm tabular-nums text-destructive-text">adminStatus.tooLong</p>',
    );
    const input = /<input[^>]*id="status-fr"[^>]*>/.exec(html)?.[0] ?? '';
    expect(input).toContain('aria-invalid="true"');
    expect(input).toContain('aria-describedby="status-fr-count"');
    expect(html).toContain(
      '<p id="status-en-count" class="text-sm tabular-nums text-muted-foreground">',
    );
  });

  it('previews the French status in a bubble, and no bubble when it is empty', () => {
    expect(render({ en: 'Open', fr: 'Ouvert aux offres' })).toMatch(
      /<p lang="fr" class="[^"]*rounded-\[4px_14px_14px_14px\][^"]*">Ouvert aux offres<\/p>/,
    );
    expect(render({ en: 'Open', fr: '  ' })).not.toContain('<p lang="fr"');
    expect(render({ en: 'Open', fr: '' })).not.toContain('<p lang="fr"');
  });

  it('follows the draft', () => {
    expect(render({ en: '', fr: 'Premier' })).toMatch(/<p lang="fr"[^>]*>Premier<\/p>/);
    const html = render({ en: '', fr: ' Second ' });
    expect(html).toMatch(/<p lang="fr"[^>]*>Second<\/p>/);
    expect(html).not.toContain('Premier');
  });
});
