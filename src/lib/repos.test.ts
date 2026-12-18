import { describe, expect, it } from 'vitest';
import { type Repository, visibleRepos } from './repos';

const repo = (name: string, extra: Partial<Repository> = {}): Repository => ({
  id: name.length,
  name,
  description: 'A project',
  html_url: `https://github.com/someone/${name}`,
  stargazers_count: 0,
  language: 'TypeScript',
  updated_at: '2024-01-01T00:00:00Z',
  pushed_at: '2024-01-01T00:00:00Z',
  fork: false,
  archived: false,
  ...extra,
});

const names = (repos: Repository[]) => repos.map((r) => r.name);

describe('visibleRepos', () => {
  it('drops forks, archived repos and repos without a description', () => {
    const repos = [
      repo('kept'),
      repo('forked', { fork: true }),
      repo('old', { archived: true }),
      repo('null-description', { description: null }),
      repo('empty-description', { description: '' }),
      repo('blank-description', { description: '   ' }),
    ];
    expect(names(visibleRepos(repos))).toEqual(['kept']);
  });

  it('drops the repos named in hidden, whatever their case', () => {
    const repos = [repo('portfolio'), repo('docker-template'), repo('Eadroma')];
    expect(names(visibleRepos(repos, ['docker-template', 'eadroma']))).toEqual(['portfolio']);
  });

  it('puts the most recently pushed first, not the most starred', () => {
    const repos = [
      repo('2022', { pushed_at: '2022-06-01T00:00:00Z', stargazers_count: 50 }),
      repo('2025', { pushed_at: '2025-03-10T00:00:00Z' }),
      repo('2024', { pushed_at: '2024-11-20T00:00:00Z', stargazers_count: 3 }),
    ];
    expect(names(visibleRepos(repos))).toEqual(['2025', '2024', '2022']);
  });

  it('leaves the input untouched', () => {
    const repos = [
      repo('a', { pushed_at: '2020-01-01T00:00:00Z' }),
      repo('b'),
      repo('c', { fork: true }),
    ];
    visibleRepos(repos);
    expect(names(repos)).toEqual(['a', 'b', 'c']);
  });
});
