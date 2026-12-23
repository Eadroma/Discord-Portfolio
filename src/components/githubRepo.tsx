import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AlertCircle, ArrowRight, Search, SearchX, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input, LanguageDot } from '@/components';
import { profile } from '@/content/profile';
import { pushedTime, type Repository, visibleRepos } from '@/lib/repos';

// Repos shown at first, and added by each "show more".
const PAGE_SIZE = 6;
// Skeleton rows while loading: about what a short list fills, so the panel barely moves.
const SKELETON_ROWS = 4;

// GitHub allows 60 unauthenticated requests per hour per IP, shared by everyone behind that IP.
// shortcut: cached for the tab's lifetime only (a reload refetches); use sessionStorage if visitors still hit the limit.
let reposRequest: Promise<Repository[]> | null = null;

function loadRepos(username: string): Promise<Repository[]> {
  reposRequest ??= fetch(
    `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100`,
  ).then(async (response) => {
    // GitHub answers 403 or 429 when the rate limit is reached.
    if (!response.ok) {
      throw new Error(
        response.status === 403 || response.status === 429 ? 'rateLimit' : 'loadError',
      );
    }
    return (await response.json()) as Repository[];
  });
  // A failed request is not cached: the next visit tries again.
  reposRequest.catch(() => (reposRequest = null));
  return reposRequest;
}

interface GitHubReposProps {
  /** Called with the number of displayable repos (before search and language filter) once loaded, null if loading failed. */
  onCount?: (count: number | null) => void;
}

const GitHubRepos: React.FC<GitHubReposProps> = ({ onCount }) => {
  const { t, i18n } = useTranslation();
  const username = profile.socials.github;
  const [allRepos, setAllRepos] = useState<Repository[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<'rateLimit' | 'loadError' | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  // Bumped by "Try again": reruns the effect, and the failed request was not cached.
  const [attempt, setAttempt] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  // Set by "Try again" only: a first load or a tab switch never moves the focus.
  const retrying = useRef(false);

  useEffect(() => {
    if (!username.trim()) return;
    let active = true;
    setLoading(true);
    setError(null);
    loadRepos(username)
      .then((data) => {
        if (!active) return;
        setAllRepos(data);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (active)
          setError(err instanceof Error && err.message === 'rateLimit' ? 'rateLimit' : 'loadError');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [username, attempt]);

  // Once a retry settles, the focus leaves the panel for the search field, or the new alert if it failed again.
  useEffect(() => {
    if (!retrying.current || loading) return;
    if (error) alertRef.current?.focus();
    else if (loaded) searchRef.current?.focus();
    else return;
    retrying.current = false;
  }, [loading, error, loaded]);

  const retry = () => {
    retrying.current = true;
    // The button goes away with the alert: hold the focus on the panel meanwhile.
    sectionRef.current?.focus();
    setAttempt((count) => count + 1);
  };

  // Filtered at render time so the cached request keeps the raw list.
  const repos = useMemo(() => visibleRepos(allRepos, profile.hiddenRepos), [allRepos]);

  useEffect(() => {
    if (error) onCount?.(null);
    else if (loaded) onCount?.(repos.length);
  }, [error, loaded, repos, onCount]);

  const languages = useMemo(
    () => [...new Set(repos.flatMap((repo) => (repo.language ? [repo.language] : [])))].sort(),
    [repos],
  );

  const filteredRepos = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return repos.filter(
      (repo) =>
        (repo.name.toLowerCase().includes(term) ||
          (repo.description?.toLowerCase().includes(term) ?? false)) &&
        (!selectedLanguage || repo.language === selectedLanguage),
    );
  }, [repos, searchTerm, selectedLanguage]);

  const filtering = searchTerm !== '' || selectedLanguage !== '';

  const clearSearch = () => {
    setSearchTerm('');
    setSelectedLanguage('');
    setShown(PAGE_SIZE);
    // The button goes away with the empty state: keep the keyboard in the panel.
    searchRef.current?.focus();
  };

  // The push date, the one the list is sorted by; none for a repo never pushed to.
  const pushedDate = (repo: Repository) => {
    const time = pushedTime(repo);
    return time === null
      ? null
      : new Date(time).toLocaleDateString(i18n.resolvedLanguage, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });
  };

  // At the end of the list, and in the empty state when every repo is hidden or GitHub has none.
  const allReposLink = (
    <a
      href={`https://github.com/${username}?tab=repositories`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center rounded px-1 text-sm font-semibold text-link underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {t('github.seeAll')}
      <ArrowRight className="ml-1 size-4" aria-hidden="true" />
      <span className="sr-only"> {t('projects.newTab')}</span>
    </a>
  );

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label={t('github.profile')}
      className="w-full rounded-xl border bg-card p-3 shadow-sm outline-none sm:p-4"
    >
      {repos.length > 0 && (
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              ref={searchRef}
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShown(PAGE_SIZE);
              }}
              placeholder={t('github.search')}
              aria-label={t('github.search')}
              className="h-11 border-transparent bg-secondary pl-9"
            />
          </div>
          {languages.length > 1 && (
            <select
              value={selectedLanguage}
              onChange={(e) => {
                setSelectedLanguage(e.target.value);
                setShown(PAGE_SIZE);
              }}
              aria-label={t('github.filter')}
              className="h-11 rounded-md border border-transparent bg-secondary px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <option value="">{t('github.filter')}</option>
              {languages.map((language) => (
                <option key={language} value={language}>
                  {language}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {repos.length > 0 && (
        // Live, so a screen reader hears the count while typing; empty until a search or a language narrows the list.
        // One line reserved, so the list does not move on the first letter typed.
        <p role="status" className="mb-2 min-h-5 text-sm text-muted-foreground">
          {filtering ? t('profileTabs.repoResults', { count: filteredRepos.length }) : null}
        </p>
      )}

      {error && (
        // Only before any list was loaded: a failed request never replaces repos already shown.
        <div
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className="flex flex-col gap-2 rounded-lg border bg-secondary p-4 outline-none sm:p-5"
        >
          <h3 className="flex items-center gap-2 text-base font-bold">
            <AlertCircle className="size-4 shrink-0 text-destructive-text" aria-hidden="true" />
            {t('github.errorTitle')}
          </h3>
          <p className="text-body text-muted-foreground">{t(`github.${error}`)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={retry}
              className="min-h-11 rounded-md bg-card px-4 text-sm font-bold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('github.retry')}
            </button>
            {allReposLink}
          </div>
        </div>
      )}

      {filtering && filteredRepos.length === 0 && (
        // A language alone always matches (the list is built from the repos): only a search gets here.
        <div className="flex flex-col items-center gap-2 rounded-lg bg-secondary px-5 py-7 text-center">
          <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
          <h3 className="w-full min-w-0 text-base font-bold [overflow-wrap:anywhere]">
            {t('github.noMatch', { term: searchTerm })}
          </h3>
          <p className="text-body text-muted-foreground">{t('github.noMatchHint')}</p>
          <button
            type="button"
            onClick={clearSearch}
            className="min-h-11 rounded-md bg-card px-4 text-sm font-bold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('github.clearSearch')}
          </button>
        </div>
      )}

      {/* Hidden while empty (no match): kept in place so the list stays after the result line. */}
      <ul className="flex flex-col divide-y overflow-hidden rounded-lg border empty:hidden">
        {filteredRepos.slice(0, shown).map((repo) => (
          <li key={repo.id}>
            <a
              href={repo.html_url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col gap-1 bg-secondary px-4 py-3 transition-colors hover:bg-accent"
            >
              <span className="flex items-baseline justify-between gap-3">
                <span
                  title={repo.name}
                  className="min-w-0 truncate text-body font-semibold group-hover:underline"
                >
                  {repo.name}
                </span>
                {pushedDate(repo) && (
                  <span className="shrink-0 font-mono text-sm text-muted-foreground">
                    {pushedDate(repo)}
                  </span>
                )}
              </span>

              <span className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <span
                  className={`line-clamp-2 min-w-0 text-sm ${repo.description ? 'text-muted-foreground' : 'text-muted-foreground/70 italic'}`}
                >
                  {repo.description ?? t('github.noDescription')}
                </span>
                <span className="flex shrink-0 items-center gap-3 text-sm text-muted-foreground">
                  {repo.language && (
                    <span className="flex items-center gap-1.5">
                      <LanguageDot name={repo.language} />
                      {repo.language}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Star className="size-3.5" aria-hidden="true" />
                    {repo.stargazers_count}
                  </span>
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>

      {filteredRepos.length > shown && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={() => setShown((count) => count + PAGE_SIZE)}
            className="min-h-11 rounded-md bg-secondary px-4 text-sm font-semibold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('github.showMore', { count: Math.min(PAGE_SIZE, filteredRepos.length - shown) })}
          </button>
        </div>
      )}

      {repos.length > 0 && <div className="mt-3 flex justify-center">{allReposLink}</div>}

      {repos.length === 0 && !loading && !error && (
        <div className="flex flex-col items-center gap-2 rounded-lg bg-secondary p-6 text-center">
          <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
          {allRepos.length > 0 ? (
            <>
              <h3 className="text-base font-semibold">{t('github.allHidden')}</h3>
              {allReposLink}
            </>
          ) : (
            <>
              <h3 className="text-base font-semibold">{t('github.noRepositories')}</h3>
              {username.trim() ? (
                allReposLink
              ) : (
                <p className="text-body text-muted-foreground">
                  {t('github.noRepositoriesConfigured')}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {loading && (
        <div role="status">
          <span className="sr-only">{t('github.loading')}</span>
          {/* Same sizes as the toolbar, the result line and the rows, so nothing jumps when the list arrives. */}
          <div aria-hidden="true" className="motion-safe:animate-pulse">
            {/* No flex-1 below sm: in a column its zero basis would squash the search block to nothing. */}
            <div className="mb-3 flex flex-col gap-2 sm:flex-row">
              <div className="h-11 rounded-md bg-secondary sm:flex-1" />
              <div className="h-11 rounded-md bg-secondary sm:w-40" />
            </div>
            <div className="mb-2 min-h-5" />
            <div className="flex flex-col divide-y overflow-hidden rounded-lg border">
              {Array.from({ length: SKELETON_ROWS }, (_, row) => (
                <div key={row} className="flex flex-col gap-1 bg-secondary px-4 py-3">
                  {/* One text-body line (15px × 1.5), then the description (two lines) and language lines, stacked below sm like a real row. */}
                  <span className="flex h-[1.40625rem] items-center justify-between gap-3">
                    <span className="h-3.5 w-2/5 rounded bg-muted-foreground/20" />
                    <span className="h-3 w-20 rounded bg-muted-foreground/15" />
                  </span>
                  <span className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-3">
                    {/* Two lines: descriptions usually fill their line-clamp-2 in this column. */}
                    <span className="flex h-10 flex-col justify-center gap-2 sm:flex-1">
                      <span className="h-3 w-full rounded bg-muted-foreground/15" />
                      <span className="h-3 w-3/5 rounded bg-muted-foreground/15" />
                    </span>
                    <span className="flex h-5 items-center">
                      <span className="h-3 w-16 rounded bg-muted-foreground/15" />
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default GitHubRepos;
