import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { localize, profile } from '@/content/profile';
import type { Project } from '@/content/types';
import { hasCaseStudy, hasWrittenStudy } from '@/lib/projects';
import Slot from './Slot';
import useReveal from './useReveal';

// The first three projects of profile.json, in that order: no GitHub call, so they show even when GitHub fails.
const pinned = (profile.projects ?? []).slice(0, 3);

const linkClass =
  'group -mx-1 inline-flex min-h-11 items-center gap-1.5 self-start rounded-sm px-1 font-bold text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring';

// frame: whether the card opens with the 16:9 block, decided for the whole list so titles of a row line up.
const PinnedCard: React.FC<{ project: Project; frame: boolean }> = ({ project, frame }) => {
  const { t, i18n } = useTranslation();
  const ref = useReveal<HTMLLIElement>();
  const lang = i18n.resolvedLanguage;
  // A page with nothing to show gets no link; one with only a cover is a project page, not a case study.
  const page = hasCaseStudy(project);
  const written = hasWrittenStudy(project);
  const cover = project.images?.[0];
  // The alt describes the shot; one that only repeats the title next to it is noise for a screen reader.
  const coverAlt = cover ? localize(cover.alt, lang).trim() : '';
  const alt = coverAlt.toLowerCase() === project.title.trim().toLowerCase() ? '' : coverAlt;

  return (
    <li ref={ref} className="flex">
      <article className="flex w-full flex-col overflow-hidden rounded-xl border bg-card dark:border-transparent">
        {/* aspect-video reserves the 16:9 box before the image loads (no layout shift). With no image in the list, cards start with their title. */}
        {frame && (
          <div className="relative aspect-video bg-secondary">
            {cover ? (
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
            ) : (
              // Next to cards with an image, a filler keeps the titles aligned; the real title is just below.
              <span
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center overflow-hidden px-4 py-3 text-center font-mono text-[13px] text-muted-foreground [overflow-wrap:anywhere]"
              >
                {project.title}
              </span>
            )}
          </div>
        )}
        <div className="flex flex-1 flex-col gap-2 p-3.5">
          <h3 className="text-[17px] font-extrabold [overflow-wrap:anywhere]">{project.title}</h3>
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
          {/* Each action is its own link: the card itself is not clickable, so nothing nests. */}
          <div className="flex flex-wrap gap-x-4">
            {page && (
              <Link to={`/projets/${project.slug}`} className={linkClass}>
                <span>
                  {t(written ? 'pinnedProjects.caseStudy' : 'pinnedProjects.viewProject')}
                  <span className="sr-only">
                    {t('pinnedProjects.about', { title: project.title })}
                  </span>
                </span>
                <ArrowRight
                  className="size-4 transition-transform duration-(--dur-fast) ease-out motion-safe:group-hover:translate-x-[3px]"
                  aria-hidden="true"
                />
              </Link>
            )}
            {/* Every pinned project has a public repo: the code is always one click away. */}
            <a
              href={`https://github.com/${profile.socials.github}/${project.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              <span>
                {t('pinnedProjects.github')}
                <span className="sr-only">
                  {t('pinnedProjects.aboutNewTab', { title: project.title })}
                </span>
              </span>
              <ArrowUpRight
                className="size-4 transition-transform duration-(--dur-fast) ease-out motion-safe:group-hover:translate-x-[2px] motion-safe:group-hover:-translate-y-[2px]"
                aria-hidden="true"
              />
            </a>
            {project.demo && (
              <a
                href={project.demo}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                <span>
                  {t('pinnedProjects.demo')}
                  <span className="sr-only">
                    {t('pinnedProjects.aboutNewTab', { title: project.title })}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-4 transition-transform duration-(--dur-fast) ease-out motion-safe:group-hover:translate-x-[2px] motion-safe:group-hover:-translate-y-[2px]"
                  aria-hidden="true"
                />
              </a>
            )}
          </div>
        </div>
      </article>
    </li>
  );
};

const PinnedProjects: React.FC = () => {
  const { t } = useTranslation();
  if (!pinned.length) return null;
  const frame = pinned.some((project) => project.images?.[0]);

  return (
    <section aria-labelledby="pinned-title" className="w-full">
      <h2 id="pinned-title" className="sr-only">
        {t('pinnedProjects.title')}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3.5">
        {pinned.map((project) => (
          <PinnedCard key={project.slug} project={project} frame={frame} />
        ))}
      </ul>
    </section>
  );
};

export default PinnedProjects;
