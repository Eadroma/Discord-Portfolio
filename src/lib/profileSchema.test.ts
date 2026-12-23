import { describe, expect, it } from 'vitest';
import real from '../content/profile.json';
import example from '../content/profile.example.json';
import type { Experience } from '../content/types';
import { readApiError, validateProfile, type Issue } from './profileSchema';

const clone = () => structuredClone(real) as Record<string, unknown> & typeof real;
const issuesOf = (input: unknown): Issue[] => {
  const result = validateProfile(input);
  return result.ok ? [] : result.issues;
};

describe('validateProfile', () => {
  it('accepts the shipped profile and the example, unchanged', () => {
    for (const profile of [real, example]) {
      const result = validateProfile(profile);
      expect(result).toEqual({ ok: true, profile });
    }
  });

  it('drops keys the Profile type does not have', () => {
    const result = validateProfile({ ...clone(), isAdmin: true });
    expect(result.ok && 'isAdmin' in result.profile).toBe(false);
  });

  it('requires both languages of a bilingual field', () => {
    const p = clone();
    p.jobTitle = { en: 'Dev', fr: '  ' };
    expect(issuesOf(p)).toEqual([{ path: 'jobTitle.fr', code: 'required' }]);
  });

  it('removes an availability status left empty in both languages', () => {
    const result = validateProfile({ ...clone(), status: { en: '', fr: '' } });
    expect(result.ok).toBe(true);
    expect(result.ok && 'status' in result.profile).toBe(false);
  });

  it('rejects impossible dates and an end before the start', () => {
    const p = clone();
    p.experiences[0] = { ...p.experiences[0], startDate: '2023-02-30' };
    p.experiences[1] = { ...p.experiences[1], startDate: '2022-05-01', endDate: '2021-01-01' };
    expect(issuesOf(p)).toEqual([
      { path: 'experiences.0.startDate', code: 'invalidDate' },
      { path: 'experiences.1.endDate', code: 'dateOrder' },
    ]);
  });

  it('treats an empty end date as a current job', () => {
    const p = clone();
    p.experiences[0] = { ...p.experiences[0], endDate: '' as unknown as null };
    const result = validateProfile(p);
    expect(result.ok && result.profile.experiences[0].endDate).toBeNull();
  });

  it('only accepts https links and #RRGGBB colors', () => {
    const p = clone();
    p.socials = { ...p.socials, linkedin: 'javascript:alert(1)' };
    p.theme = { ...p.theme, accent: 'red' };
    // Keep the name: the admin may reorder skills, and a renamed one could collide with another.
    p.skills[0] = { ...p.skills[0], icon: 'http://example.com/logo.svg' };
    expect(issuesOf(p)).toEqual([
      { path: 'socials.linkedin', code: 'invalidUrl' },
      { path: 'theme.accent', code: 'invalidColor' },
      { path: 'skills.0.icon', code: 'invalidUrl' },
    ]);
  });

  it('flags a skill listed twice, whatever the case', () => {
    const p = clone();
    p.skills.push({ name: p.skills[0].name.toUpperCase(), icon: undefined as unknown as string });
    expect(issuesOf(p)).toEqual([
      { path: `skills.${p.skills.length - 1}.name`, code: 'duplicate' },
    ]);
  });

  it('checks project slugs and only lets safe image sources through', () => {
    const p = structuredClone(example);
    const base = p.projects[0];
    p.projects = [
      { ...base, slug: 'Bad Slug' },
      { ...base, images: [{ src: 'javascript:alert(1)', alt: { en: 'x', fr: 'x' } }] },
      { ...base },
    ];
    expect(issuesOf(p)).toEqual([
      { path: 'projects.0.slug', code: 'invalidSlug' },
      { path: 'projects.1.images.0.src', code: 'invalidUrl' },
      { path: 'projects.2.slug', code: 'duplicate' },
    ]);
  });

  it('drops the empty item a trailing comma leaves in a project stack', () => {
    const p = structuredClone(example);
    p.projects[0] = { ...p.projects[0], stack: ['React', ' ', ''] };
    const result = validateProfile(p);
    expect(result.ok && result.profile.projects?.[0]?.stack).toEqual(['React']);
  });

  it('does not count a trailing empty item against the 10-item stack limit', () => {
    const p = structuredClone(example);
    const ten = Array.from({ length: 10 }, (_, i) => `Tech ${String(i)}`);
    p.projects[0] = { ...p.projects[0], stack: [...ten, ''] };
    const result = validateProfile(p);
    expect(result.ok && result.profile.projects?.[0]?.stack).toEqual(ten);
  });

  it('leaves out case-study sections written in neither language', () => {
    const p = structuredClone(example);
    p.projects[0] = { ...p.projects[0], problem: { en: '', fr: '' } };
    const result = validateProfile(p);
    expect(result.ok).toBe(true);
    expect(result.ok && 'problem' in (result.profile.projects?.[0] ?? {})).toBe(false);
  });

  it('limits a project summary to 140 characters per language', () => {
    const p = structuredClone(example);
    p.projects[0] = { ...p.projects[0], summary: { en: 'x'.repeat(140), fr: 'x'.repeat(141) } };
    expect(issuesOf(p)).toEqual([{ path: 'projects.0.summary.fr', code: 'tooLong' }]);
  });

  it('ships project summaries of 140 characters at most in both languages', () => {
    for (const project of real.projects) {
      expect(project.summary.en.trim().length).toBeLessThanOrEqual(140);
      expect(project.summary.fr.trim().length).toBeLessThanOrEqual(140);
    }
  });

  it('keeps an experience stack and highlight, and omits them when empty', () => {
    const p = clone();
    const xp: Experience[] = p.experiences;
    const highlight = { en: 'Shipped it', fr: 'Livré' };
    xp[0] = { ...xp[0], stack: ['React', ' '], highlight };
    xp[1] = { ...xp[1], stack: [], highlight: { en: '', fr: '' } };
    const result = validateProfile(p);
    expect(result.ok && result.profile.experiences[0]).toMatchObject({
      stack: ['React'],
      highlight,
    });
    expect(result.ok).toBe(true);
    const empty = result.ok ? result.profile.experiences[1] : {};
    expect('stack' in empty || 'highlight' in empty).toBe(false);
  });

  it('limits an experience stack to 10 items of 30 characters and a highlight to 160', () => {
    const p = clone();
    const xp: Experience[] = p.experiences;
    xp[0] = {
      ...xp[0],
      stack: Array.from({ length: 11 }, (_, i) => `Tech ${String(i)}`),
    };
    xp[1] = {
      ...xp[1],
      stack: ['x'.repeat(31)],
      highlight: { en: 'x'.repeat(161), fr: 'ok' },
    };
    xp[2] = { ...xp[2], stack: 'React' as unknown as string[] };
    expect(issuesOf(p)).toEqual([
      { path: 'experiences.0.stack', code: 'tooMany' },
      { path: 'experiences.1.stack.0', code: 'tooLong' },
      { path: 'experiences.1.highlight.en', code: 'tooLong' },
      { path: 'experiences.2.stack', code: 'invalidType' },
    ]);
  });

  it('accepts whole years of experience from 1 to 80, or none', () => {
    const withYears = (yearsOfExperience: unknown) =>
      validateProfile({ ...clone(), yearsOfExperience });
    const kept = withYears(6);
    expect(kept.ok && kept.profile.yearsOfExperience).toBe(6);
    const absent = withYears(undefined);
    expect(absent.ok && 'yearsOfExperience' in absent.profile).toBe(false);
    for (const bad of [-1, 0, 2.5, 81, '6', null, Number.NaN]) {
      const result = withYears(bad);
      expect(result.ok ? [] : result.issues).toEqual([
        { path: 'yearsOfExperience', code: 'invalidType' },
      ]);
    }
  });

  it('keeps hidden repo names, and omits the list when absent or empty', () => {
    const withHidden = (hiddenRepos: unknown) => validateProfile({ ...clone(), hiddenRepos });
    const kept = withHidden(['dotfiles', ' ', 'docker-template', '']);
    expect(kept.ok && kept.profile.hiddenRepos).toEqual(['dotfiles', 'docker-template']);
    for (const none of [undefined, [], ['', ' ']]) {
      const result = withHidden(none);
      expect(result.ok && 'hiddenRepos' in result.profile).toBe(false);
    }
  });

  it('rejects a hidden repo list that is not a list of repo names', () => {
    expect(issuesOf({ ...clone(), hiddenRepos: 'dotfiles' })).toEqual([
      { path: 'hiddenRepos', code: 'invalidType' },
    ]);
    expect(issuesOf({ ...clone(), hiddenRepos: ['ok', 'not a repo', 3] })).toEqual([
      { path: 'hiddenRepos.1', code: 'invalidRepoName' },
      { path: 'hiddenRepos.2', code: 'invalidType' },
    ]);
    const many = Array.from({ length: 101 }, (_, i) => `repo-${String(i)}`);
    expect(issuesOf({ ...clone(), hiddenRepos: many })).toEqual([
      { path: 'hiddenRepos', code: 'tooMany' },
    ]);
  });

  it('flags a project repo that is not a repo name with invalidRepoName', () => {
    const p = clone();
    p.projects = [{ ...p.projects[0], repo: 'my repo' }];
    expect(issuesOf(p)).toEqual([{ path: 'projects.0.repo', code: 'invalidRepoName' }]);
    p.projects = [{ ...p.projects[0], repo: 'my_repo.v2-x' }];
    expect(issuesOf(p)).toEqual([]);
  });

  it('rejects something that is not a profile at all', () => {
    expect(issuesOf('nope')).toEqual([{ path: '', code: 'invalidType' }]);
    expect(issuesOf({})).toContainEqual({ path: 'name', code: 'required' });
  });

  it('keeps a valid project status, drops an empty one and rejects anything else', () => {
    const withStatus = (projectStatus: unknown) => {
      const p = clone();
      p.projects = [{ ...p.projects[0], projectStatus } as unknown as (typeof p.projects)[0]];
      return p;
    };
    const kept = validateProfile(withStatus('ongoing'));
    expect(kept.ok && kept.profile.projects?.[0].projectStatus).toBe('ongoing');
    for (const missing of [undefined, '']) {
      const result = validateProfile(withStatus(missing));
      expect(result.ok && 'projectStatus' in (result.profile.projects?.[0] ?? {})).toBe(false);
    }
    expect(issuesOf(withStatus('foo'))).toEqual([
      { path: 'projects.0.projectStatus', code: 'invalidType' },
    ]);
  });
});

describe('readApiError', () => {
  it('reads the code and the issues of a 400 from one body read', async () => {
    const issues = [{ path: 'name', code: 'required' }];
    const response = new Response(JSON.stringify({ error: 'invalid', issues }), { status: 400 });
    expect(await readApiError(response)).toEqual({ error: 'invalid', issues });
  });

  it('falls back to upstream when the body is not JSON', async () => {
    expect(await readApiError(new Response('<html>', { status: 502 }))).toEqual({
      error: 'upstream',
      issues: [],
    });
  });

  const read400 = (issues: unknown) =>
    readApiError(new Response(JSON.stringify({ error: 'invalid', issues }), { status: 400 }));

  it.each([
    ['null', [null]],
    ['an issue without a path', [{ code: 'required' }]],
    ['a number path and an unknown code', [{ path: 1, code: 'x' }]],
    ['an unknown code', [{ path: 'name', code: 'notACode' }]],
    ['a non-array', { path: 'name', code: 'required' }],
  ])('drops malformed issues: %s', async (_, issues) => {
    expect(await read400(issues)).toEqual({ error: 'invalid', issues: [] });
  });

  it('keeps only the well-formed issues of a mixed list', async () => {
    const valid = [
      { path: 'name', code: 'required' },
      { path: 'experiences.0.endDate', code: 'dateOrder' },
    ];
    const issues = [null, valid[0], { code: 'required' }, 'name', { path: 'email' }, valid[1]];
    expect(await read400(issues)).toEqual({ error: 'invalid', issues: valid });
  });

  it('returns no issues for a 400 without them', async () => {
    const response = new Response(JSON.stringify({ error: 'invalid' }), { status: 400 });
    expect(await readApiError(response)).toEqual({ error: 'invalid', issues: [] });
  });
});
