import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LanguageDot from '@/components/LanguageDot';
import { localize, profile as user } from '@/content/profile';
import { formatMonthYear } from '@/lib/dates';

/** Roles shown before the "+N" button, on every screen size. */
export const VISIBLE_ROLES = 8;

// Free text (a pasted URL, a long role name) breaks anywhere rather than widening the 300 px panel.
const wrap = '[overflow-wrap:anywhere]';
const label = 'text-xs font-bold tracking-wider text-muted-foreground uppercase';
const contactLink =
  'inline-flex min-h-11 max-w-full items-center rounded-sm break-all text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring';

/** Month and year of the earliest job, or undefined without any. Dates are YYYY-MM-DD, so they sort as text. */
const memberSince = (language: string | undefined) => {
  const first = user.experiences.map((e) => e.startDate).sort()[0];
  return first && formatMonthYear(first, language?.startsWith('fr') ? 'fr-FR' : 'en-US');
};

/** Design F "About" panel: description, roles, member since and contact, beside the tabs' content. */
const AboutPanel: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const language = i18n.resolvedLanguage;

  const since = memberSince(language);
  // Only a positive number: 0 or a null saved by the admin would read "0 years" or "null years".
  const years =
    typeof user.yearsOfExperience === 'number' && user.yearsOfExperience > 0
      ? t('aboutPanel.years', { count: user.yearsOfExperience })
      : undefined;
  const memberLine = [since, years].filter(Boolean).join(' \u00b7 ');

  const hidden = user.skills.length - VISIBLE_ROLES;
  const roles = expanded || hidden <= 0 ? user.skills : user.skills.slice(0, VISIBLE_ROLES);
  const phone = user.phone.trim();
  const email = user.email.trim();

  return (
    <aside
      aria-label={t('aboutPanel.label')}
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
    >
      <section className="flex flex-col gap-1.5">
        <h2 className={label}>{t('aboutPanel.about')}</h2>
        <p className={`text-body ${wrap}`}>{localize(user.description, language)}</p>
      </section>

      {user.skills.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className={label}>{t('aboutPanel.roles')}</h2>
          <ul id="about-roles" className="flex flex-wrap gap-1.5">
            {roles.map((skill) => (
              <li
                key={skill.name}
                className={`flex min-w-0 items-center gap-1.5 rounded-md bg-secondary px-2 py-1 text-sm font-medium ${wrap}`}
              >
                <LanguageDot name={skill.name} />
                {skill.name}
              </li>
            ))}
          </ul>
          {hidden > 0 && (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls="about-roles"
              aria-label={expanded ? undefined : t('aboutPanel.moreLabel', { count: hidden })}
              onClick={() => {
                setExpanded((open) => !open);
              }}
              className="min-h-11 w-fit rounded-md border border-dashed px-3 text-sm font-semibold text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {expanded ? t('aboutPanel.showLess') : t('aboutPanel.more', { count: hidden })}
            </button>
          )}
        </section>
      )}

      {memberLine && (
        <section className="flex flex-col gap-1">
          <h2 className={label}>{t('aboutPanel.memberSince')}</h2>
          <p className={`text-body ${wrap}`}>{memberLine}</p>
        </section>
      )}

      {(email || phone) && (
        <section className="flex flex-col">
          <h2 className={`${label} mb-1`}>{t('aboutPanel.contact')}</h2>
          {email && (
            <a href={`mailto:${email}`} className={contactLink}>
              {email}
            </a>
          )}
          {phone && (
            <a href={`tel:${phone.replace(/\s/g, '')}`} className={contactLink}>
              {phone}
            </a>
          )}
        </section>
      )}
    </aside>
  );
};

export default AboutPanel;
