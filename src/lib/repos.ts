/** The fields of a GitHub repository that the home page list reads. */
export interface Repository {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  language: string | null;
  updated_at: string;
  pushed_at: string;
  fork: boolean;
  archived: boolean;
}

/**
 * The repositories worth showing a recruiter: no forks, no archived repos, none without a description
 * (blank counts as none) and none named in `hidden`; the most recently pushed first.
 */
export const visibleRepos = <T extends Repository>(
  repos: readonly T[],
  hidden: readonly string[] = [],
): T[] => {
  const hiddenNames = new Set(hidden.map((name) => name.toLowerCase()));
  return repos
    .filter(
      (repo) =>
        !repo.fork &&
        !repo.archived &&
        (repo.description?.trim() ?? '') !== '' &&
        !hiddenNames.has(repo.name.toLowerCase()),
    )
    .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at));
};
