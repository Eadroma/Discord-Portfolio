import React, { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Code2, ExternalLink, MessageSquare } from 'lucide-react';
import { localize, profile, type Localized, type Project } from '@/content/profile';
import Slot from '@/components/Slot';
import useReveal from '@/components/useReveal';
import { languageColor } from '@/lib/languageColors';
import NotFound from '@/pages/NotFound';

const projects = profile.projects ?? [];

/** Opening a page on #section: the browser's own jump ran before React rendered the section. */
const scrollToHash = (hash: string) => {
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Malformed escape such as #%E0%A4%A: look the raw id up rather than crash the page.
  }
  if (id) document.getElementById(id)?.scrollIntoView();
};

// Says "maybe missing" (unknown slug, no neighbour before the first or after the last),
// which plain indexing hides from TypeScript.
const projectAt = (index: number): Project | undefined =>
  index >= 0 ? projects[index] : undefined;

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const action = `inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-4 font-semibold transition-colors ${focusRing}`;
const label = 'text-xs font-bold tracking-wider text-muted-foreground uppercase';

/** A case-study section: fades in on scroll; its anchor clears the bar (about 100 px under 640 px). */
const Section: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({
  id,
  title,
  children,
}) => {
  const ref = useReveal<HTMLElement>();
  // The hash target is shown at once: a hidden section sits 12 px lower and the jump would miss its title.
  const targeted = useLocation().hash === `#${id}`;
  return (
    <section
      ref={targeted ? undefined : ref}
      id={id}
      className="flex scroll-mt-28 flex-col gap-3 sm:scroll-mt-20"
    >
      <h2 className={label}>{title}</h2>
      {children}
    </section>
  );
};

/** One row of the facts box: hidden in production while empty, a Slot in development. */
const Fact: React.FC<{ term: string; value: unknown; children: React.ReactNode }> = ({
  term,
  value,
  children,
}) => {
  const { t } = useTranslation();
  if (!Slot.isFilled(value) && !import.meta.env.DEV) return null;
  return (
    <div>
      <dt className={label}>{term}</dt>
      <dd className="mt-0.5">
        <Slot label={t('projectPage.slot.fact')} value={value}>
          {children}
        </Slot>
      </dd>
    </div>
  );
};

const CaseStudy: React.FC<{ project: Project; index: number }> = ({ project, index }) => {
  const { t, i18n } = useTranslation();
  const coverRef = useReveal<HTMLDivElement>();
  const { hash } = useLocation();
  // Runs after the sections' own effects, so the targeted one is already in place and visible.
  useEffect(() => {
    scrollToHash(hash);
  }, [hash]);
  const language = i18n.resolvedLanguage;
  const text = (value: Localized) => localize(value, language);
  const previous = projectAt(index - 1);
  const next = projectAt(index + 1);
  const cover = project.images?.[0];
  const gallery = project.images?.slice(1) ?? [];
  const choices = project.choices ?? [];
  const hasSections =
    [project.problem, project.result, project.lessons].some(Boolean) ||
    choices.length > 0 ||
    gallery.length > 0;
  // Data color, darkened so white text keeps at least 4.5:1 even on pure white (45%: 4.75:1, see contrast.test.ts).
  const hue = languageColor(project.stack[0] ?? '');
  const heroBackground = `linear-gradient(120deg, color-mix(in srgb, ${hue} 25%, #000), color-mix(in srgb, ${hue} 45%, #000))`;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-3 py-6 sm:px-4 lg:py-10">
      <div className="flex flex-col gap-2">
        <Link
          to="/"
          className={`group inline-flex min-h-11 items-center gap-1.5 self-start rounded font-semibold text-link ${focusRing}`}
        >
          <ArrowLeft
            className="size-4 transition-transform duration-(--dur-fast) ease-(--ease-out) motion-safe:group-hover:-translate-x-[3px]"
            aria-hidden="true"
          />
          {t('projectPage.back')}
        </Link>

        <article className="overflow-clip rounded-2xl border bg-popover dark:border-transparent">
          <header
            className="flex min-h-50 flex-col justify-end gap-2 px-4 py-5 text-white sm:min-h-65 sm:px-8 sm:py-7"
            style={{ background: heroBackground }}
          >
            <nav aria-label={t('projects.breadcrumb')}>
              <ol className="flex flex-wrap items-center gap-1.5 text-body">
                <li>
                  <Link
                    to="/"
                    className="rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {t('projects.breadcrumb')}
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li aria-current="page" className="min-w-0 break-words">
                  {project.title}
                </li>
              </ol>
            </nav>
            <h1 className="max-w-155 text-3xl leading-tight font-extrabold tracking-tight break-words sm:text-[44px]">
              {project.title}
            </h1>
            <Slot label={t('projectPage.slot.summary')} value={project.summary}>
              <p className="max-w-[60ch] text-lg font-medium">{text(project.summary)}</p>
            </Slot>
          </header>

          <div className="grid grid-cols-1 gap-8 p-4 sm:p-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="flex min-w-0 flex-col gap-7">
              {/* The wrapper only exists with a cover: an empty one would still take a gap. */}
              <Slot label={t('projectPage.slot.cover')} value={cover} block>
                {cover && (
                  <div ref={coverRef}>
                    <figure className="flex flex-col gap-2">
                      {/* The caption carries the description: an alt with the same words would be read twice. */}
                      <img
                        src={cover.src}
                        alt=""
                        className="aspect-video w-full rounded-xl border bg-secondary object-cover"
                      />
                      <figcaption className="text-sm text-muted-foreground">
                        {text(cover.alt)}
                      </figcaption>
                    </figure>
                  </div>
                )}
              </Slot>

              {!hasSections && (
                <p className="max-w-prose text-body text-muted-foreground">{t('projects.soon')}</p>
              )}

              {project.problem && (
                <Section id="probleme" title={t('projects.sections.problem')}>
                  <p className="text-base whitespace-pre-line">{text(project.problem)}</p>
                </Section>
              )}

              {choices.length > 0 && (
                <Section id="choix" title={t('projects.sections.choices')}>
                  <ol className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
                    {choices.map((choice, i) => (
                      <li
                        key={text(choice.title)}
                        className="flex flex-col gap-2 rounded-xl border bg-card p-4 dark:border-transparent"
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
                </Section>
              )}

              {(project.result || gallery.length > 0) && (
                <Section id="resultat" title={t('projects.sections.result')}>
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
                </Section>
              )}

              {project.lessons && (
                <Section id="retenu" title={t('projects.sections.lessons')}>
                  <p className="text-base whitespace-pre-line">{text(project.lessons)}</p>
                </Section>
              )}
            </div>

            <aside className="flex flex-col gap-3.5 self-start rounded-xl border bg-card p-5 lg:sticky lg:top-20">
              <dl className="flex flex-col gap-3.5">
                <Fact term={t('projects.facts.role')} value={project.role}>
                  {project.role && text(project.role)}
                </Fact>
                <Fact term={t('projects.facts.period')} value={project.period}>
                  {project.period && text(project.period)}
                </Fact>
                <Fact term={t('projects.projectStatus.label')} value={project.projectStatus}>
                  {project.projectStatus && t(`projects.projectStatus.${project.projectStatus}`)}
                </Fact>
                <Fact term={t('projects.facts.stack')} value={project.stack}>
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {project.stack.map((tech) => (
                      <li
                        key={tech}
                        className="inline-flex items-center gap-1.5 rounded bg-secondary px-2 py-0.5 text-sm"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: languageColor(tech) }}
                        />
                        {tech}
                      </li>
                    ))}
                  </ul>
                </Fact>
              </dl>
              <a
                href={`https://github.com/${profile.socials.github}/${project.repo}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`${action} mt-1 bg-primary text-primary-foreground hover:bg-primary-hover`}
              >
                <Code2 className="size-4" aria-hidden="true" />
                {t('projects.viewCode')}
                <span className="sr-only">{t('projects.newTab')}</span>
              </a>
              {project.demo && (
                <a
                  href={project.demo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${action} bg-secondary hover:bg-accent`}
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {t('projects.demo')}
                  <span className="sr-only">{t('projects.newTab')}</span>
                </a>
              )}
              <Link to="/contact" className={`${action} bg-secondary hover:bg-accent`}>
                <MessageSquare className="size-4" aria-hidden="true" />
                {t('projectPage.talk')}
              </Link>
            </aside>
          </div>
        </article>
      </div>

      {(previous ?? next) && (
        <nav aria-label={t('projects.others')} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {previous ? (
            <Link
              to={`/projets/${previous.slug}`}
              className={`flex flex-col gap-1 rounded-xl bg-card p-4 hover:bg-accent ${focusRing}`}
            >
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                <ArrowLeft className="size-4" aria-hidden="true" />
                {t('projects.previous')}
              </span>
              <span className="text-lg font-bold break-words">{previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link
              to={`/projets/${next.slug}`}
              className={`flex flex-col items-end gap-1 rounded-xl bg-card p-4 text-right hover:bg-accent ${focusRing}`}
            >
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                {t('projects.next')}
                <ArrowRight className="size-4" aria-hidden="true" />
              </span>
              <span className="text-lg font-bold break-words">{next.title}</span>
            </Link>
          )}
        </nav>
      )}
    </div>
  );
};

/** A project's case study. Sections appear once written; facts come from profile.json. */
const ProjectPage = () => {
  const { slug } = useParams();
  const index = projects.findIndex((p) => p.slug === slug);
  const project = projectAt(index);
  if (!project) return <NotFound />;
  // Keyed so moving to the previous or next project remounts it and its reveals start over.
  return <CaseStudy key={project.slug} project={project} index={index} />;
};

// A static, not a named export, so the file still only exports a component (react-refresh lint).
ProjectPage.scrollToHash = scrollToHash;

export default ProjectPage;
