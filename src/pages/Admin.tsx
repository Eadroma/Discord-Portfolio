import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AlertTriangle, ExternalLink, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AdminNav from '@/components/admin/AdminNav';
import { OverLimitProvider } from '@/components/admin/fields';
import ProfileEditor from '@/components/admin/ProfileEditor';
import PublishBar from '@/components/admin/PublishBar';
import { profile, type Profile } from '@/content/profile';
import { readApiError, shownIssues, validateProfile, type Issue } from '@/lib/profileSchema';

type Page =
  | { kind: 'loading' }
  | { kind: 'login'; reason?: string }
  | { kind: 'error'; error: string }
  | { kind: 'ready' };

// Kept across the trip to Discord when the session expires mid-edit, so no work is lost.
const DRAFT_KEY = 'adminDraft';

const initials = profile.name
  .split(/\s+/)
  .map((word) => word[0])
  .join('')
  .slice(0, 2)
  .toUpperCase();

const Admin: React.FC = () => {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const [page, setPage] = useState<Page>({ kind: 'loading' });
  const [draft, setDraft] = useState<Profile | null>(null);
  const [saved, setSaved] = useState<Profile | null>(null);
  const [sha, setSha] = useState('');
  const [branch, setBranch] = useState('');
  const [serverIssues, setServerIssues] = useState<Issue[]>([]);
  const [attempted, setAttempted] = useState(false);
  // The server refused fields: Publier waits for an edit before trying again.
  const [serverBlocked, setServerBlocked] = useState(false);
  const [message, setMessage] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [lastCommit, setLastCommit] = useState<string | null>(null);
  // A counter past its limit blocks Publier right away, before any try (other errors wait for one).
  const [overLimit, setOverLimit] = useState<ReadonlySet<string>>(() => new Set());

  const load = useCallback(async () => {
    setPage({ kind: 'loading' });
    const response = await fetch('/api/admin/profile');
    if (response.status === 401) {
      setPage({ kind: 'login', reason: params.get('error') ?? undefined });
      return;
    }
    if (!response.ok) {
      setPage({ kind: 'error', error: (await readApiError(response)).error });
      return;
    }
    const data = (await response.json()) as { profile: unknown; sha: string; branch: string };
    const result = validateProfile(data.profile);
    if (!result.ok) {
      setPage({ kind: 'error', error: 'remoteInvalid' });
      return;
    }

    let start = result.profile;
    try {
      const kept = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as {
        sha: string;
        draft: Profile;
      } | null;
      sessionStorage.removeItem(DRAFT_KEY);
      // Only if nobody published in between; otherwise the kept draft would undo their change.
      if (kept?.sha === data.sha) start = kept.draft;
    } catch {
      // No storage, or unreadable: start from the published version.
    }

    setSaved(result.profile);
    setDraft(start);
    setSha(data.sha);
    setBranch(data.branch);
    setConflict(false);
    setServerBlocked(false);
    setPage({ kind: 'ready' });
  }, [params]);

  useEffect(() => {
    load().catch(() => setPage({ kind: 'error', error: 'upstream' }));
  }, [load]);

  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);

  // Back to the published profile: the server's last refusal no longer applies, for good.
  useEffect(() => {
    if (dirty) return;
    setServerIssues([]);
    setServerBlocked(false);
  }, [dirty]);

  // Warn before closing the tab with unpublished edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (page.kind === 'loading') {
    return (
      <div role="status" aria-label={t('admin.loading')} className="flex justify-center p-16">
        <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (page.kind === 'login') {
    return (
      <div className="grid place-items-center px-4 py-12">
        <div className="flex w-full max-w-110 flex-col gap-3.5 rounded-xl bg-card p-8 text-center shadow-sm">
          <span
            className="grid size-14 place-items-center self-center rounded-2xl bg-primary font-extrabold text-primary-foreground"
            aria-hidden="true"
          >
            {initials}
          </span>
          <h1 className="text-2xl font-extrabold">{t('admin.login.title')}</h1>
          {page.reason && (
            <p
              role="alert"
              className="rounded-md bg-destructive/15 p-3 text-body text-destructive-text"
            >
              {t(`admin.errors.${page.reason}`, { defaultValue: t('admin.errors.login') })}
            </p>
          )}
          <p className="text-body text-muted-foreground">{t('admin.login.text')}</p>
          {/* A full navigation: the server sends the browser to Discord. */}
          <a
            href="/api/auth/login"
            className="flex min-h-12 items-center justify-center rounded-md bg-primary px-5 text-body font-bold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            {t('admin.login.button')}
          </a>
          <Link
            to="/"
            className="inline-flex min-h-11 items-center justify-center text-body text-link"
          >
            {t('admin.login.back')}
          </Link>
        </div>
      </div>
    );
  }

  if (page.kind === 'error' || !draft) {
    const error = page.kind === 'error' ? page.error : 'upstream';
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
        <AlertTriangle className="size-10 text-destructive" aria-hidden="true" />
        <h1 className="text-2xl font-extrabold">{t('admin.errors.title')}</h1>
        <p className="text-body text-muted-foreground">
          {t(`admin.errors.${error}`, { defaultValue: t('admin.errors.upstream') })}
        </p>
        <Button variant="secondary" className="h-11" onClick={() => void load()}>
          <RefreshCw aria-hidden="true" />
          {t('admin.actions.retry')}
        </Button>
      </div>
    );
  }

  // After a first try at publishing, fields show their errors as they are typed.
  const issues = shownIssues(draft, attempted, serverIssues);
  const errorAt = (path: string) => {
    const issue = issues.find((i) => i.path === path);
    return issue && t(`admin.issues.${issue.code}`);
  };
  // A counter past its limit lights its section too, from the first character over.
  const hasErrorsUnder = (prefix: string) =>
    issues.some((i) => i.path.startsWith(prefix)) ||
    [...overLimit].some((path) => path.startsWith(prefix));
  // Server issues stay listed until the next try; any edit lifts their block, local errors still apply.
  const localInvalid = attempted && !validateProfile(draft).ok;
  const blocked = conflict || serverBlocked || localInvalid || overLimit.size > 0;
  // After an edit, the server's issues stay on their fields but no longer set the bar's title.
  const barState = conflict
    ? 'conflict'
    : serverBlocked || localInvalid || overLimit.size > 0
      ? 'errors'
      : dirty
        ? 'dirty'
        : 'clean';

  const patch = (edit: (d: Profile) => void) => {
    setServerBlocked(false);
    setDraft((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      edit(next);
      return next;
    });
  };

  const publish = async () => {
    setAttempted(true);
    setServerIssues([]);
    const result = validateProfile(draft);
    if (!result.ok) {
      toast.error(t('admin.fixErrors'));
      return;
    }
    setPublishing(true);
    try {
      const response = await fetch('/api/admin/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: result.profile, sha, message }),
      });
      if (response.ok) {
        const body = (await response.json()) as { sha: string; commitUrl: string };
        setSha(body.sha);
        setSaved(result.profile);
        setDraft(result.profile);
        setMessage('');
        setAttempted(false);
        setServerIssues([]);
        setLastCommit(body.commitUrl);
        toast.success(t('admin.published', { branch }));
        return;
      }
      if (response.status === 401) {
        try {
          sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ sha, draft }));
        } catch {
          // Storage blocked: the login screen still works, the edits are lost.
        }
        setPage({ kind: 'login', reason: 'expired' });
        return;
      }
      if (response.status === 409) {
        setConflict(true);
        return;
      }
      const { error, issues } = await readApiError(response);
      if (response.status === 400) {
        setServerIssues(issues);
        // A 400 without fields says nothing to fix: retrying stays possible.
        setServerBlocked(issues.length > 0);
      }
      toast.error(
        t(`admin.errors.${error}`, {
          defaultValue: t('admin.errors.upstream'),
        }),
      );
    } catch {
      toast.error(t('admin.errors.upstream'));
    } finally {
      setPublishing(false);
    }
  };

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setPage({ kind: 'login' });
  };

  return (
    <div className="flex flex-col md:min-h-[calc(100dvh-3.5rem)] md:flex-row">
      <div className="bg-card md:w-60 md:shrink-0">
        <AdminNav hasErrorsUnder={hasErrorsUnder} onLogout={() => void logout()} />
      </div>

      {/* Anchors land below the fixed navbar and, on narrow screens, the section row. */}
      <div className="flex w-full max-w-205 min-w-0 flex-col gap-5 px-4 pt-4 pb-[calc(var(--admin-bar-height,8rem)+1.5rem)] md:px-10 md:pt-8 [&_h2[id]]:scroll-mt-44 sm:[&_h2[id]]:scroll-mt-32 md:[&_h2[id]]:scroll-mt-20">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-extrabold">{t('admin.title')}</h1>
          <p className="text-body text-muted-foreground">{t('admin.subtitle', { branch })}</p>
        </header>

        {conflict && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-lg border-t-3 border-idle bg-card px-4 py-3.5"
          >
            <p className="text-body font-bold">{t('admin.conflict.title')}</p>
            <p className="text-body text-muted-foreground">{t('admin.conflict.text')}</p>
            <Button variant="secondary" className="h-11 self-start" onClick={() => void load()}>
              <RefreshCw aria-hidden="true" />
              {t('admin.conflict.reload')}
            </Button>
          </div>
        )}

        {lastCommit && !dirty && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border-t-3 border-online bg-card px-4 py-3.5"
          >
            <p className="flex-[1_1_16rem] text-body">
              <b>{t('admin.published', { branch })}</b>{' '}
              <span className="text-muted-foreground">{t('admin.publishedDetail')}</span>
            </p>
            <a
              href={lastCommit}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 font-bold text-link underline-offset-2 hover:underline"
            >
              {t('admin.seeCommit')}
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          </div>
        )}

        {/* Covers every field, ProjectsEditor included: ProfileEditor renders it. */}
        <OverLimitProvider onChange={setOverLimit}>
          <ProfileEditor
            draft={draft}
            patch={patch}
            errorAt={errorAt}
            hasErrorsUnder={hasErrorsUnder}
          />
        </OverLimitProvider>
      </div>

      {/* Hidden right after a publish, as the banner above says it all; back with the next edit. */}
      {!(lastCommit && !dirty) && (
        <PublishBar
          state={barState}
          dirty={dirty}
          message={message}
          onMessage={setMessage}
          publishing={publishing}
          blocked={blocked}
          onPublish={() => void publish()}
        />
      )}
    </div>
  );
};

export default Admin;
