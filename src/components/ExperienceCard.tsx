import React from 'react';
import { useTranslation } from 'react-i18next';
import { localize, profile as user, type Experience } from '@/content/profile';
import { formatMonthYear, monthsBetween } from '@/lib/dates';
import { cn } from '@/lib/utils';
import Slot from './Slot';
import useReveal from './useReveal';

// Most recent first. Dates are YYYY-MM-DD, so string order is date order.
const experiences = [...user.experiences].sort((a, b) => b.startDate.localeCompare(a.startDate));

// A job starting after the current month. It stops being upcoming by itself once its start month arrives.
const isUpcoming = (e: Experience) => monthsBetween(e.startDate, null) < 1;

function useDates() {
  const { t, i18n } = useTranslation();
  const formatDate = (date: string) =>
    formatMonthYear(date, i18n.resolvedLanguage?.startsWith('fr') ? 'fr-FR' : 'en-US');
  // Machine-readable dates, with "present" for the current job.
  // An upcoming job without an end date shows its start month only: it is not "present" yet.
  const rangeElement = (e: Experience) => (
    <>
      <time dateTime={e.startDate}>{formatDate(e.startDate)}</time>
      {e.endDate ? (
        <>
          {' — '}
          <time dateTime={e.endDate}>{formatDate(e.endDate)}</time>
        </>
      ) : (
        !isUpcoming(e) && ` — ${t('experience.present')}`
      )}
    </>
  );
  const duration = (e: Experience) => {
    // An upcoming job has no length yet: no negative or zero count.
    // It switches to "1 month" by itself once its start month arrives.
    if (isUpcoming(e)) return t('experience.upcoming');
    const months = monthsBetween(e.startDate, e.endDate);
    const years = t('experience.duration.years', { count: Math.floor(months / 12) });
    const rest = t('experience.duration.months', { count: months % 12 });
    if (months < 12) return rest;
    if (months % 12 === 0) return years;
    return t('experience.duration.yearsAndMonths', { years, months: rest });
  };
  return { rangeElement, duration };
}

// One step of the Parcours timeline: fades in on scroll, staggered with the steps entering with it.
// The dot only repeats what the dates say (filled accent for a past job, green for the current one,
// an outline for an upcoming one), so it is hidden from screen readers.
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
            isUpcoming(experience)
              ? 'border-2 border-muted-foreground bg-transparent'
              : experience.endDate === null
                ? 'bg-online'
                : 'bg-primary',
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
                  <li key={tech} className="rounded-md bg-secondary px-2 py-0.5 font-mono text-sm">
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

const ExperienceCard: React.FC = () => {
  const { t } = useTranslation();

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
