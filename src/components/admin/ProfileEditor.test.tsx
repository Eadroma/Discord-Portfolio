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
