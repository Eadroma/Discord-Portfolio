import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/** The form's sections, in page order: the `Section` heading id and the issue paths it holds. */
const SECTIONS = [
  {
    id: 'admin-profile',
    label: 'profile',
    paths: ['name', 'jobTitle', 'description', 'location', 'status', 'yearsOfExperience'],
  },
  { id: 'admin-contact', label: 'contact', paths: ['email', 'phone', 'socials.', 'hiddenRepos'] },
  { id: 'admin-theme', label: 'theme', paths: ['theme.'] },
  { id: 'admin-skills', label: 'skills', paths: ['skills'] },
  { id: 'admin-experiences', label: 'experiences', paths: ['experiences'] },
  { id: 'admin-projects', label: 'projects', paths: ['projects'] },
] as const;

const item =
  'flex min-h-11 shrink-0 items-center justify-between gap-2.5 whitespace-nowrap rounded-md px-2.5 text-body font-semibold transition-colors duration-(--dur-fast)';

// On phones the row scrolls sideways: bring a link reached with Tab into view.
const reveal = (e: React.FocusEvent<HTMLElement>) => {
  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
};

interface AdminNavProps {
  /** True when a field under this path prefix has an error. */
  hasErrorsUnder: (prefix: string) => boolean;
  onLogout: () => void;
}

/** Anchors to the form's sections; the one at the top of the screen is marked current. */
const AdminNav: React.FC<AdminNavProps> = ({ hasErrorsUnder, onLogout }) => {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<string>(SECTIONS[0].id);

  // A section is current while it crosses a line a fifth of the way down the screen.
  useEffect(() => {
    const sections = SECTIONS.map((s) => document.getElementById(s.id)?.closest('section')).filter(
      (s): s is HTMLElement => s != null,
    );
    if (!sections.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        const id = hit?.target.getAttribute('aria-labelledby');
        if (id) setCurrent(id);
      },
      { rootMargin: '-20% 0px -79% 0px' },
    );
    sections.forEach((s) => {
      observer.observe(s);
    });
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <nav
      aria-label={t('admin.nav.label')}
      className="sticky top-25 z-30 flex gap-0.5 overflow-x-auto bg-card p-2 sm:top-14 md:top-14 md:max-h-[calc(100dvh-3.5rem-var(--admin-bar-height,0px))] md:flex-col md:overflow-y-auto md:px-2 md:py-4"
    >
      <span className="px-2.5 py-1.5 text-xs font-bold tracking-wider text-muted-foreground uppercase max-md:hidden">
        {t('admin.title')}
      </span>
      {SECTIONS.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          aria-current={current === s.id ? 'location' : undefined}
          onClick={() => {
            setCurrent(s.id);
          }}
          onFocus={reveal}
          className={`${item} text-muted-foreground hover:bg-accent/60 hover:text-foreground aria-[current]:bg-accent aria-[current]:text-foreground`}
        >
          {t(`admin.sections.${s.label}`)}
          {/* Mixed on --card, not see-through: it keeps 4.5:1 on the current item's --accent too. */}
          {s.paths.some((p) => hasErrorsUnder(p)) && (
            <span className="rounded-lg bg-[color-mix(in_srgb,var(--destructive)_10%,var(--card))] px-1.5 text-xs font-bold text-destructive-text">
              {t('admin.hasErrors')}
            </span>
          )}
        </a>
      ))}
      <span className="mx-2.5 my-2 h-px shrink-0 bg-border max-md:my-1 max-md:h-auto max-md:w-px" />
      <Link to="/" onFocus={reveal} className={`${item} text-foreground hover:bg-accent/60`}>
        {t('admin.nav.portfolio')}
      </Link>
      <button
        type="button"
        onClick={onLogout}
        onFocus={reveal}
        className={`${item} text-left text-destructive-text hover:bg-accent/60`}
      >
        {t('header.CTA.logout')}
      </button>
    </nav>
  );
};

export default AdminNav;
