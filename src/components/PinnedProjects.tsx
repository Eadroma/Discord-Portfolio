import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Pin } from 'lucide-react';
import { localize, profile } from '@/content/profile';
import type { Project } from '@/content/types';
import { hasCaseStudy } from '@/lib/projects';
import { languageColor } from '@/lib/languageColors';
import Slot from './Slot';
import useReveal from './useReveal';

// The first three projects of profile.json, in that order.
const pinned = (profile.projects ?? []).slice(0, 3);

// Hover lift and press only move without reduced motion; the ::after shadow fades in either way.
const card =
  'group relative grid h-full rounded-[14px] border bg-card outline-none transition-transform duration-(--dur-base) ease-out focus-visible:ring-2 focus-visible:ring-ring motion-safe:hover:-translate-y-[3px] motion-safe:active:scale-[0.99] sm:grid-cols-[260px_minmax(0,1fr)] dark:border-transparent after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:opacity-0 after:shadow-xl after:transition-opacity after:duration-(--dur-base) after:ease-linear after:content-[""] hover:after:opacity-100';

const PinnedCard: React.FC<{ project: Project }> = ({ project }) => {
  const { t, i18n } = useTranslation();
  const ref = useReveal<HTMLLIElement>();
  // Without a written case study, the page would be empty: send the visitor to the code.
  const study = hasCaseStudy(project);
  const cover = project.images?.[0]?.src;

  const content = (
    <>
      {/* 16:9 on every card, image or not, so all cards keep the same height. */}
      <div className="self-start overflow-hidden rounded-t-[13px] bg-secondary sm:self-stretch sm:rounded-l-[13px] sm:rounded-tr-none">
        <div className="grid aspect-video place-items-center">
          <Slot value={cover} label={t('projects.card.shot')}>
            <img
              src={cover}
              alt=""
              loading="lazy"
              // A missing file leaves the neutral background, not the browser's broken-image icon.
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
              className="size-full object-cover"
            />
          </Slot>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2 px-5 py-4">
        <h3 className="text-lg font-extrabold">{project.title}</h3>
        <Slot block value={project.summary} label={t('projects.card.summary')}>
          <p className="line-clamp-3 text-body text-muted-foreground">
            {localize(project.summary, i18n.resolvedLanguage)}
          </p>
        </Slot>
        <Slot value={project.stack} label={t('projects.card.stack')}>
          <ul className="flex flex-wrap gap-1.5" aria-label={t('projects.facts.stack')}>
            {project.stack.map((tech) => (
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
        <span className="mt-auto flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link">
          {t(study ? 'projects.read' : 'projects.viewCode')}
          <ArrowRight
            className="size-4 transition-transform duration-(--dur-fast) ease-out motion-safe:group-hover:translate-x-[3px]"
            aria-hidden="true"
          />
          {!study && <span className="sr-only">{t('projects.newTab')}</span>}
        </span>
      </div>
    </>
  );

  return (
    <li ref={ref}>
      {study ? (
        <Link to={`/projets/${project.slug}`} className={card}>
          {content}
        </Link>
      ) : (
        <a
          href={`https://github.com/${profile.socials.github}/${project.repo}`}
          target="_blank"
          rel="noopener noreferrer"
          className={card}
        >
          {content}
        </a>
      )}
    </li>
  );
};

const PinnedProjects: React.FC = () => {
  const { t } = useTranslation();
  if (!pinned.length) return null;

  return (
    <section aria-labelledby="pinned-title" className="w-full">
      <h2
        id="pinned-title"
        className="mb-3 flex items-center gap-2 text-xs font-bold tracking-wider text-muted-foreground uppercase"
      >
        <Pin className="size-4 text-primary" aria-hidden="true" />
        {t('projects.pinned')}
      </h2>
      <ul className="grid gap-4">
        {pinned.map((project) => (
          <PinnedCard key={project.slug} project={project} />
        ))}
      </ul>
    </section>
  );
};

export default PinnedProjects;
