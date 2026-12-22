import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Pin } from 'lucide-react';
import { localize, profile } from '@/content/profile';
import type { Project } from '@/content/types';
import { hasCaseStudy } from '@/lib/projects';
import Slot from './Slot';
import useReveal from './useReveal';

// The first three projects of profile.json, in that order: no GitHub call, so they show even when GitHub fails.
const pinned = (profile.projects ?? []).slice(0, 3);

const linkClass =
  'group -mx-1 inline-flex min-h-11 items-center gap-1.5 self-start rounded-sm px-1 font-bold text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring';

const PinnedCard: React.FC<{ project: Project }> = ({ project }) => {
  const { t, i18n } = useTranslation();
  const ref = useReveal<HTMLLIElement>();
  const lang = i18n.resolvedLanguage;
  // Without a written case study, the page would be empty: send the visitor to the code.
  const study = hasCaseStudy(project);
  const cover = project.images?.[0];
  // The alt describes the shot; one that only repeats the title next to it is noise for a screen reader.
  const coverAlt = cover ? localize(cover.alt, lang).trim() : '';
  const alt = coverAlt.toLowerCase() === project.title.trim().toLowerCase() ? '' : coverAlt;

  return (
    <li ref={ref} className="flex">
      <article className="flex w-full flex-col overflow-hidden rounded-xl border bg-card dark:border-transparent">
        {/* aspect-video reserves the 16:9 box before the image loads (no layout shift); without one it stays a plain block. */}
        <div className="relative aspect-video bg-secondary">
          {cover && (
            <img
              src={cover.src}
              alt={alt}
              loading="lazy"
              // A missing file leaves the neutral background, not the browser's broken-image icon.
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
              className="absolute inset-0 size-full object-cover"
            />
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-3.5">
          <h2 className="text-lg font-extrabold">{project.title}</h2>
          <Slot block value={project.summary} label={t('projects.card.summary')}>
            <p className="flex-1 text-body text-muted-foreground">
              {localize(project.summary, lang)}
            </p>
          </Slot>
          <ul className="flex flex-wrap gap-1.5" aria-label={t('projects.facts.stack')}>
            {project.stack.map((tech) => (
              <li key={tech} className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-xs">
                {tech}
              </li>
            ))}
          </ul>
          {study ? (
            <Link
              to={`/projets/${project.slug}`}
              aria-label={t('pinnedProjects.caseStudyOf', { title: project.title })}
              className={linkClass}
            >
              {t('pinnedProjects.caseStudy')}
              <ArrowRight
                className="size-4 transition-transform duration-(--dur-fast) ease-out motion-safe:group-hover:translate-x-[3px]"
                aria-hidden="true"
              />
            </Link>
          ) : (
            <a
              href={`https://github.com/${profile.socials.github}/${project.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('pinnedProjects.codeOf', { title: project.title })}
              className={linkClass}
            >
              {t('pinnedProjects.code')}
              <ArrowRight
                className="size-4 transition-transform duration-(--dur-fast) ease-out motion-safe:group-hover:translate-x-[3px]"
                aria-hidden="true"
              />
            </a>
          )}
        </div>
      </article>
    </li>
  );
};

const PinnedProjects: React.FC = () => {
  const { t } = useTranslation();
  if (!pinned.length) return null;

  // Card titles are h2 (design F, where the tabs name the panel), so the label above them is not a heading.
  return (
    <section aria-labelledby="pinned-title" className="w-full">
      <p
        id="pinned-title"
        className="mb-3 flex items-center gap-2 text-xs font-bold tracking-wider text-muted-foreground uppercase"
      >
        <Pin className="size-4 text-primary" aria-hidden="true" />
        {t('projects.pinned')}
      </p>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3.5">
        {pinned.map((project) => (
          <PinnedCard key={project.slug} project={project} />
        ))}
      </ul>
    </section>
  );
};

export default PinnedProjects;
