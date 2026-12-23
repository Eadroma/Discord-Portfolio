/** The fields of a GitHub repository that the home page list reads. */
export interface Repository {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  language: string | null;
  /** Date of the last push, shown on the card; GitHub sends null for an empty repo. */
  pushed_at: string | null;
  fork: boolean;
  archived: boolean;
}

/** Milliseconds of the last push, or null when it is missing or not a date. */
export const pushedTime = (repo: Pick<Repository, 'pushed_at'>): number | null => {
  const time = repo.pushed_at ? Date.parse(repo.pushed_at) : Number.NaN;
  return Number.isNaN(time) ? null : time;
};

/**
 * The repositories worth showing a recruiter: no forks, no archived repos, none without a description
 * (blank counts as none) and none named in `hidden`; the most recently pushed first, and those without a push date last,
 * in their original order.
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
    .sort((a, b) => {
      const [ta, tb] = [pushedTime(a), pushedTime(b)];
      if (ta === null || tb === null) return ta === tb ? 0 : ta === null ? 1 : -1;
      return tb - ta;
    });
};
