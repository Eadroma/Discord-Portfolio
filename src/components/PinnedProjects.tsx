import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Pin } from 'lucide-react';
import { localize, profile } from '@/content/profile';
import { hasCaseStudy } from '@/lib/projects';

// The first three projects of profile.json, in that order.
const pinned = (profile.projects ?? []).slice(0, 3);

const card =
  'group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm outline-none transition-[border-color,transform] duration-200 ease-out hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring motion-safe:hover:-translate-y-0.5';

const PinnedProjects: React.FC = () => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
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
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {pinned.map((project) => {
          // Without a written case study, the page would be empty: send the visitor to the code.
          const study = hasCaseStudy(project);
          const content = (
            <>
              {project.images?.[0] && (
                <img
                  src={project.images[0].src}
                  alt=""
                  loading="lazy"
                  className="aspect-video w-full border-b bg-secondary object-cover"
                />
              )}
              <div className="flex flex-1 flex-col gap-2 p-4">
                <h3 className="text-base font-bold">{project.title}</h3>
                <p className="line-clamp-3 text-body text-muted-foreground">
                  {localize(project.summary, language)}
                </p>
                <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={t('projects.facts.stack')}>
                  {project.stack.map((tech) => (
                    <li
                      key={tech}
                      className="rounded bg-secondary px-1.5 py-0.5 text-xs font-medium"
                    >
                      {tech}
                    </li>
                  ))}
                </ul>
                <span className="mt-auto flex items-center gap-1 pt-2 text-sm font-semibold text-link">
                  {t(study ? 'projects.read' : 'projects.viewCode')}
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                  {!study && <span className="sr-only">{t('projects.newTab')}</span>}
                </span>
              </div>
            </>
          );

          return (
            <li key={project.slug}>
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
        })}
      </ul>
    </section>
  );
};

export default PinnedProjects;
