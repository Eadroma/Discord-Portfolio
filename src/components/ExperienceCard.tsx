import React from 'react';
import { useTranslation } from 'react-i18next';
import { localize, profile as user, type Experience } from '@/content/profile';
import { formatMonthYear, monthsBetween } from '@/lib/dates';
import { languageColor } from '@/lib/languageColors';
import { cn } from '@/lib/utils';
import Slot from './Slot';
import useReveal from './useReveal';

// Most recent first. Dates are YYYY-MM-DD, so string order is date order.
const experiences = [...user.experiences].sort((a, b) => b.startDate.localeCompare(a.startDate));

function useDates() {
  const { t, i18n } = useTranslation();
  const formatDate = (date: string) =>
    formatMonthYear(date, i18n.resolvedLanguage?.startsWith('fr') ? 'fr-FR' : 'en-US');
  const range = (e: Experience) =>
    `${formatDate(e.startDate)} — ${e.endDate ? formatDate(e.endDate) : t('experience.present')}`;
  // Same text as range(), with machine-readable dates.
  const rangeElement = (e: Experience) => (
    <>
      <time dateTime={e.startDate}>{formatDate(e.startDate)}</time>
      {' — '}
      {e.endDate ? (
        <time dateTime={e.endDate}>{formatDate(e.endDate)}</time>
      ) : (
        t('experience.present')
      )}
    </>
  );
  const duration = (e: Experience) => {
    const months = monthsBetween(e.startDate, e.endDate);
    const years = t('experience.duration.years', { count: Math.floor(months / 12) });
    const rest = t('experience.duration.months', { count: months % 12 });
    if (months < 12) return rest;
    if (months % 12 === 0) return years;
    return t('experience.duration.yearsAndMonths', { years, months: rest });
  };
  return { range, rangeElement, duration };
}

// One step of the Parcours timeline: fades in on scroll, staggered with the steps entering with it.
// The dot only repeats what the dates say (green for the current job), so it is hidden from screen readers.
const ExperienceItem: React.FC<{ experience: Experience }> = ({ experience }) => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const { rangeElement, duration } = useDates();
  const ref = useReveal<HTMLLIElement>();

  return (
    <li ref={ref} className="group grid grid-cols-[1rem_minmax(0,1fr)] gap-3.5">
      <span className="flex flex-col items-center" aria-hidden="true">
        <span
          className={cn(
            'mt-1.5 size-3 shrink-0 rounded-full',
            experience.endDate === null ? 'bg-online' : 'bg-primary',
          )}
        />
        {/* The line stops at the last dot; the text keeps its bottom padding, so the card's bottom space is unchanged. */}
        <span className="w-0.5 flex-1 bg-border group-last:hidden" />
      </span>
      <div className="flex min-w-0 flex-col gap-2 pb-6">
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h3 className="text-base font-bold">{experience.company}</h3>
          <span className="text-body text-muted-foreground">
            {localize(experience.position, language)}
          </span>
          <p className="font-mono text-sm text-muted-foreground">
            {rangeElement(experience)}
            <span aria-hidden="true"> · </span>
            {duration(experience)}
          </p>
        </header>
        {/* The wrapper keeps the inline hint from stretching; left out when it would be empty, so no extra gap. */}
        {(import.meta.env.DEV || Slot.isFilled(experience.stack)) && (
          <div>
            <Slot label={t('experience.slots.stack')} value={experience.stack}>
              <ul className="flex flex-wrap gap-1.5" aria-label={t('experience.stack')}>
                {experience.stack?.map((tech) => (
                  <li
                    key={tech}
                    className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2 py-0.5 text-sm"
                  >
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: languageColor(tech) }}
                      aria-hidden="true"
                    />
                    {tech}
                  </li>
                ))}
              </ul>
            </Slot>
          </div>
        )}
        {experience.description && (
          <p className="max-w-prose text-body text-muted-foreground">
            {localize(experience.description, language)}
          </p>
        )}
        <Slot label={t('experience.slots.highlight')} value={experience.highlight} block>
          {experience.highlight && (
            <p className="max-w-prose text-body">{localize(experience.highlight, language)}</p>
          )}
        </Slot>
      </div>
    </li>
  );
};

interface ExperienceCardProps {
  /** "compact": name, position and dates for the side column; "full": timeline with stack and result. */
  variant?: 'compact' | 'full';
}

const ExperienceCard: React.FC<ExperienceCardProps> = ({ variant = 'full' }) => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const { range } = useDates();

  if (variant === 'compact') {
    // Information, not an action: the timeline never animates (motion.md).
    return (
      <section className="w-full rounded-xl border bg-card p-4">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-muted-foreground uppercase">
          {t('experience.title')}
        </h2>
        <ol className="grid gap-3.5">
          {experiences.map((experience) => (
            <li
              key={`${experience.company}-${experience.startDate}`}
              className="grid grid-cols-[0.75rem_minmax(0,1fr)] gap-3"
            >
              <span
                className={cn(
                  'mt-1.5 size-2.5 rounded-full',
                  experience.endDate === null ? 'bg-online' : 'bg-primary',
                )}
                aria-hidden="true"
              />
              <div className="text-body">
                <span className="font-bold">{experience.company}</span>
                {' · '}
                {localize(experience.position, language)}
                <small className="block text-sm text-muted-foreground tabular-nums">
                  {range(experience)}
                </small>
              </div>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section className="w-full">
      {/* The tab already names the timeline on screen (design F); the heading stays for screen readers. */}
      <h2 className="sr-only">{t('experience.timeline')}</h2>
      <ol className="rounded-xl border bg-card px-4 pt-5 sm:px-5">
        {experiences.map((experience) => (
          <ExperienceItem
            key={`${experience.company}-${experience.startDate}`}
            experience={experience}
          />
        ))}
      </ol>
    </section>
  );
};

export default ExperienceCard;
