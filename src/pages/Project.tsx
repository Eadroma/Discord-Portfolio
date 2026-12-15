import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Code2, ExternalLink } from 'lucide-react';
import { localize, profile, type Localized, type Project } from '@/content/profile';
import NotFound from '@/pages/NotFound';

const projects = profile.projects ?? [];

// Says "maybe missing" (unknown slug, no neighbour before the first or after the last),
// which plain indexing hides from TypeScript.
const projectAt = (index: number): Project | undefined =>
  index >= 0 ? projects[index] : undefined;

const sectionTitle = 'text-2xl font-extrabold';

/** A project's case study. Sections appear once written; facts come from profile.json. */
const ProjectPage: React.FC = () => {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const index = projects.findIndex((p) => p.slug === slug);
  const project = projectAt(index);
  if (!project) return <NotFound />;

  const text = (value: Localized) => localize(value, language);
  const previous = projectAt(index - 1);
  const next = projectAt(index + 1);
  const cover = project.images?.[0];
  const gallery = project.images?.slice(1) ?? [];
  const choices = project.choices ?? [];

  // The table of contents lists only what exists.
  const sections = [
    { id: 'probleme', title: t('projects.sections.problem'), shown: !!project.problem },
    { id: 'choix', title: t('projects.sections.choices'), shown: choices.length > 0 },
    {
      id: 'resultat',
      title: t('projects.sections.result'),
      shown: !!project.result || gallery.length > 0,
    },
    { id: 'retenu', title: t('projects.sections.lessons'), shown: !!project.lessons },
  ].filter((s) => s.shown);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-3 py-6 sm:px-4 lg:py-10">
      <nav aria-label={t('projects.breadcrumb')}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link to="/" className="rounded hover:text-foreground">
              {t('projects.breadcrumb')}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-semibold text-foreground">
            {project.title}
          </li>
        </ol>
      </nav>

      <header className="flex flex-wrap items-end gap-8">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
          <p className="text-sm font-semibold text-muted-foreground">
            #{project.slug}
            {project.period && ` · ${text(project.period)}`}
          </p>
          <h1 className="text-4xl leading-none font-extrabold tracking-tight text-balance sm:text-5xl">
            {project.title}
          </h1>
          <p className="max-w-[40ch] text-lg">{text(project.summary)}</p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://github.com/${profile.socials.github}/${project.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground outline-none transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Code2 className="size-4" aria-hidden="true" />
              {t('projects.viewCode')}
            </a>
            {project.demo && (
              <a
                href={project.demo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-secondary px-4 font-semibold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ExternalLink className="size-4" aria-hidden="true" />
                {t('projects.demo')}
              </a>
            )}
          </div>
        </div>

        <dl className="grid flex-[1_1_280px] grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5 rounded-xl bg-card p-5 text-body">
          {project.role && (
            <>
              <dt className="text-muted-foreground">{t('projects.facts.role')}</dt>
              <dd>{text(project.role)}</dd>
            </>
          )}
          {project.period && (
            <>
              <dt className="text-muted-foreground">{t('projects.facts.period')}</dt>
              <dd>{text(project.period)}</dd>
            </>
          )}
          {project.projectStatus && (
            <>
              <dt className="text-muted-foreground">{t('projects.projectStatus.label')}</dt>
              <dd>{t(`projects.projectStatus.${project.projectStatus}`)}</dd>
            </>
          )}
          <dt className="text-muted-foreground">{t('projects.facts.stack')}</dt>
          <dd className="flex flex-wrap gap-1.5">
            {project.stack.map((tech) => (
              <span key={tech} className="rounded border px-2 text-sm">
                {tech}
              </span>
            ))}
          </dd>
        </dl>
      </header>

      {cover && (
        <figure className="flex flex-col gap-2">
          {/* The caption carries the description: an alt with the same words would be read twice. */}
          <img src={cover.src} alt="" className="w-full rounded-xl border" />
          <figcaption className="text-sm text-muted-foreground">{text(cover.alt)}</figcaption>
        </figure>
      )}

      {sections.length === 0 ? (
        <p className="max-w-prose rounded-xl bg-card p-5 text-body text-muted-foreground">
          {t('projects.soon')}
        </p>
      ) : (
        <div className="flex flex-wrap items-start gap-12">
          <nav
            aria-label={t('projects.toc')}
            className="flex-[1_1_200px] lg:sticky lg:top-20 lg:max-w-60"
          >
            <p className="mb-2 px-2.5 text-xs font-bold tracking-wider text-muted-foreground uppercase">
              {t('projects.toc')}
            </p>
            <ul className="flex flex-col gap-0.5">
              {sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="block rounded-md px-2.5 py-1.5 text-body text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <span aria-hidden="true" className="mr-1 opacity-60">
                      #
                    </span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <article className="flex max-w-[70ch] min-w-0 flex-[999_1_560px] flex-col gap-12">
            {project.problem && (
              <section id="probleme" className="flex scroll-mt-20 flex-col gap-3">
                <h2 className={sectionTitle}>{t('projects.sections.problem')}</h2>
                <p className="text-base whitespace-pre-line">{text(project.problem)}</p>
              </section>
            )}

            {choices.length > 0 && (
              <section id="choix" className="flex scroll-mt-20 flex-col gap-4">
                <h2 className={sectionTitle}>{t('projects.sections.choices')}</h2>
                <ol className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
                  {choices.map((choice, i) => (
                    <li
                      key={text(choice.title)}
                      className="flex flex-col gap-2 rounded-xl bg-card p-4"
                    >
                      <span className="text-sm font-semibold text-primary">
                        {t('projects.choice', { n: i + 1 })}
                      </span>
                      <h3 className="text-lg font-bold">{text(choice.title)}</h3>
                      <p className="text-body whitespace-pre-line text-muted-foreground">
                        {text(choice.text)}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {(project.result || gallery.length > 0) && (
              <section id="resultat" className="flex scroll-mt-20 flex-col gap-4">
                <h2 className={sectionTitle}>{t('projects.sections.result')}</h2>
                {project.result && (
                  <p className="text-base whitespace-pre-line">{text(project.result)}</p>
                )}
                {gallery.length > 0 && (
                  <ul className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
                    {gallery.map((image) => (
                      <li key={image.src}>
                        <img
                          src={image.src}
                          alt={text(image.alt)}
                          loading="lazy"
                          className="w-full rounded-xl border"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {project.lessons && (
              <section id="retenu" className="flex scroll-mt-20 flex-col gap-3">
                <h2 className={sectionTitle}>{t('projects.sections.lessons')}</h2>
                <p className="text-base whitespace-pre-line">{text(project.lessons)}</p>
              </section>
            )}
          </article>
        </div>
      )}

      <section
        aria-labelledby="project-cta"
        className="flex flex-wrap items-center gap-4 rounded-xl bg-card p-5"
      >
        <div className="min-w-0 flex-[1_1_260px]">
          <h2 id="project-cta" className="text-lg font-bold">
            {t('projects.cta.title')}
          </h2>
          <p className="text-body text-muted-foreground">{t('projects.cta.text')}</p>
        </div>
        <Link
          to="/contact"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 font-semibold text-primary-foreground outline-none transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          {t('projects.cta.button')}
        </Link>
      </section>

      {(previous ?? next) && (
        <nav
          aria-label={t('projects.others')}
          className="grid grid-cols-1 gap-3 border-t pt-8 sm:grid-cols-2"
        >
          {previous ? (
            <Link
              to={`/projets/${previous.slug}`}
              className="flex flex-col gap-1 rounded-xl bg-card p-4 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                <ArrowLeft className="size-4" aria-hidden="true" />
                {t('projects.previous')}
              </span>
              <span className="text-lg font-bold">{previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link
              to={`/projets/${next.slug}`}
              className="flex flex-col items-end gap-1 rounded-xl bg-card p-4 text-right outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                {t('projects.next')}
                <ArrowRight className="size-4" aria-hidden="true" />
              </span>
              <span className="text-lg font-bold">{next.title}</span>
            </Link>
          )}
        </nav>
      )}
    </div>
  );
};

export default ProjectPage;
