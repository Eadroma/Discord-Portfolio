import React, { useEffect, useRef, useState } from 'react';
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

/** Quiet time after the last scroll event that ends a click's scroll. */
const SETTLE_MS = 150;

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

  // While a click's scroll runs, the clicked section stays current; set to null when it ends.
  const clicked = useRef<string | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const headings = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (h): h is HTMLElement => h != null,
    );
    if (!headings.length) return;

    // The current section is the last heading at or above where an anchor puts it (its
    // scroll-margin), so a clicked heading always counts; at the page end, the last one.
    const update = () => {
      if (clicked.current) return;
      const root = document.documentElement;
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 2) {
        setCurrent(headings[headings.length - 1].id);
        return;
      }
      let id = headings[0].id;
      for (const h of headings) {
        const line = parseFloat(getComputedStyle(h).scrollMarginTop) || 0;
        if (h.getBoundingClientRect().top <= line + 2) id = h.id;
      }
      setCurrent(id);
    };
    // At most one update per frame: each reads the layout of every heading.
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    // A click's scroll is over once scroll events stop for a moment.
    const onScroll = () => {
      if (clicked.current) {
        clearTimeout(settle.current);
        settle.current = setTimeout(release, SETTLE_MS);
        return;
      }
      schedule();
    };
    // The user scrolls on their own: follow the page again.
    const release = () => {
      clicked.current = null;
      clearTimeout(settle.current);
    };
    const userScroll = () => {
      if (clicked.current) release();
    };
    const userEvents = ['wheel', 'touchstart', 'keydown'] as const;

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', schedule);
    userEvents.forEach((e) => {
      window.addEventListener(e, userScroll, { passive: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', schedule);
      userEvents.forEach((e) => {
        window.removeEventListener(e, userScroll);
      });
    };
  }, []);

  const pick = (id: string) => {
    setCurrent(id);
    clicked.current = id;
    // Released by the end of the scroll it starts, or at once if there is nothing to scroll.
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      clicked.current = null;
    }, SETTLE_MS);
  };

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
            pick(s.id);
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
