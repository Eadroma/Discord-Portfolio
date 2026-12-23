import React, { useEffect, useRef } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Code2, ExternalLink } from 'lucide-react';
import { localize, profile, type Localized, type Project } from '@/content/profile';
import Slot from '@/components/Slot';
import useReveal, { reveal } from '@/components/useReveal';
import NotFound from '@/pages/NotFound';

const projects = profile.projects ?? [];

/** Opening a page on #section (or following a table of contents link): the browser's own jump ran before React rendered the section. */
const scrollToHash = (hash: string) => {
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Malformed escape such as #%E0%A4%A: look the raw id up rather than crash the page.
  }
  const target = id ? document.getElementById(id) : null;
  if (!target) return;
  target.scrollIntoView();
  // Keyboard and screen reader users land in the section, not back on the link they followed.
  target.focus({ preventScroll: true });
};

// Says "maybe missing" (unknown slug), which plain indexing hides from TypeScript.
const projectAt = (index: number): Project | undefined =>
  index >= 0 ? projects[index] : undefined;

/** Anchors of the sections, kept stable across languages; the table of contents shows a translated name. */
const SECTION_IDS = {
  problem: 'probleme',
  choices: 'choix',
  result: 'resultat',
  lessons: 'retenu',
} as const;
type SectionKey = keyof typeof SECTION_IDS;

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const action = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-semibold transition-colors ${focusRing}`;
const label = 'text-xs font-bold tracking-wider text-muted-foreground uppercase';

/** A case-study section: fades in on scroll; its anchor clears the bar (about 100 px under 640 px). */
const Section: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({
  id,
  title,
  children,
}) => {
  const ref = useRef<HTMLElement>(null);
  // The hash target is shown at once: a hidden section sits 12 px lower and the jump would miss its title.
  // Becoming the target undoes a pending reveal; effect cleanups run before CaseStudy's jump, so it lands right.
  const targeted = useLocation().hash === `#${id}`;
  // Once seen (scrolled to or targeted), a section that stops being the target stays visible.
  const seen = useRef(false);
  useEffect(() => {
    if (targeted) seen.current = true;
    if (!ref.current || seen.current) return;
    // Becoming the target runs this cleanup, which shows the section at once.
    return reveal(ref.current);
  }, [targeted]);
  return (
    <section
      ref={ref}
      id={id}
      tabIndex={-1}
      className="flex scroll-mt-28 outline-none flex-col gap-3.5 sm:scroll-mt-20"
    >
      <h2 className="text-2xl font-extrabold sm:text-[26px]">{title}</h2>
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
    <div className="col-span-2 grid grid-cols-subgrid">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words">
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
  // Loops back to the first project; a lone project has no other one to point to.
  const next = projects.length > 1 ? projectAt((index + 1) % projects.length) : undefined;
  const cover = project.images?.[0];
  const gallery = project.images?.slice(1) ?? [];
  const choices = project.choices ?? [];
  // Only the written sections, in page order: the table of contents lists exactly these.
  const sections = [
    project.problem && 'problem',
    choices.length > 0 && 'choices',
    (project.result ?? gallery.length > 0) && 'result',
    project.lessons && 'lessons',
  ].filter((key): key is SectionKey => typeof key === 'string');
  const meta = [`#${project.slug}`, t('projectPage.kind')];
  if (project.period && Slot.isFilled(project.period)) meta.push(text(project.period));

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-5 sm:px-8 lg:pb-16">
      <nav aria-label={t('projectPage.breadcrumb')} className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link
              to="/"
              className={`inline-flex min-h-11 items-center rounded hover:text-foreground hover:underline ${focusRing}`}
            >
              {t('projects.breadcrumb')}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="min-w-0 font-semibold break-words text-foreground">
            {project.title}
          </li>
        </ol>
      </nav>

      <header className="flex flex-wrap items-end gap-x-12 gap-y-7">
        <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-3.5">
          <p className="font-mono text-sm break-words text-muted-foreground">{meta.join(' · ')}</p>
          <h1 className="text-[40px] leading-[1.05] font-extrabold tracking-tight break-words sm:text-[64px]">
            {project.title}
          </h1>
          <Slot label={t('projectPage.slot.summary')} value={project.summary}>
            <p className="max-w-[46ch] text-lg sm:text-[21px]">{text(project.summary)}</p>
          </Slot>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://github.com/${profile.socials.github}/${project.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`${action} bg-primary font-bold text-primary-foreground hover:bg-primary-hover`}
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
          </div>
        </div>
        <dl className="grid min-w-0 flex-[1_1_300px] grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 rounded-xl bg-card p-4.5 text-body">
          <Fact term={t('projects.facts.role')} value={project.role}>
            {project.role && text(project.role)}
          </Fact>
          <Fact term={t('projects.facts.period')} value={project.period}>
            {project.period && text(project.period)}
          </Fact>
          <Fact term={t('projects.facts.stack')} value={project.stack}>
            {project.stack.join(' · ')}
          </Fact>
          <Fact term={t('projects.projectStatus.label')} value={project.projectStatus}>
            {project.projectStatus && t(`projects.projectStatus.${project.projectStatus}`)}
          </Fact>
        </dl>
      </header>

      {/* The wrapper only exists with a cover: an empty one would still take a gap. */}
      <Slot label={t('projectPage.slot.cover')} value={cover} block>
        {cover && (
          <div ref={coverRef}>
            <figure className="flex flex-col gap-2">
              {/* The caption carries the description: an alt with the same words would be read twice. */}
              <img
                src={cover.src}
                alt=""
                className="aspect-video w-full rounded-xl border bg-card object-cover"
              />
              <figcaption className="text-sm text-muted-foreground">{text(cover.alt)}</figcaption>
            </figure>
          </div>
        )}
      </Slot>

      {sections.length === 0 ? (
        <p className="max-w-prose text-body text-muted-foreground">{t('projects.soon')}</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-x-12 gap-y-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label={t('projectPage.toc')} className="lg:sticky lg:top-20">
            <h2 className={`${label} px-2.5 pb-1.5`}>{t('projectPage.toc')}</h2>
            <ul className="flex flex-wrap gap-x-1.5 gap-y-0.5 lg:flex-col">
              {sections.map((key) => (
                <li key={key}>
                  <Link
                    to={{ hash: SECTION_IDS[key] }}
                    onClick={(event) => {
                      // Same hash: the location does not change, so the hash effect would not jump again.
                      if (hash !== `#${SECTION_IDS[key]}`) return;
                      event.preventDefault();
                      scrollToHash(hash);
                    }}
                    aria-current={hash === `#${SECTION_IDS[key]}` ? 'location' : undefined}
                    className={`flex min-h-11 items-center rounded-md px-2.5 font-medium text-muted-foreground hover:bg-secondary hover:text-foreground aria-[current]:bg-secondary aria-[current]:text-foreground ${focusRing}`}
                  >
                    <span aria-hidden="true" className="mr-1.5">
                      #
                    </span>
                    {t(`projectPage.anchors.${key}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <article className="flex max-w-[72ch] min-w-0 flex-col gap-10">
            {project.problem && (
              <Section id={SECTION_IDS.problem} title={t('projects.sections.problem')}>
                <p className="whitespace-pre-line">{text(project.problem)}</p>
              </Section>
            )}

            {choices.length > 0 && (
              <Section id={SECTION_IDS.choices} title={t('projects.sections.choices')}>
                <ol className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
                  {choices.map((choice, i) => (
                    <li
                      key={text(choice.title)}
                      className="flex flex-col gap-1.5 rounded-xl bg-card p-4"
                    >
                      <span className="font-mono text-sm text-link">
                        {t('projects.choice', { n: i + 1 })}
                      </span>
                      <h3 className="text-[17px] font-bold">{text(choice.title)}</h3>
                      <p className="text-body whitespace-pre-line text-muted-foreground">
                        {text(choice.text)}
                      </p>
                    </li>
                  ))}
                </ol>
              </Section>
            )}

            {(project.result ?? gallery.length > 0) && (
              <Section id={SECTION_IDS.result} title={t('projects.sections.result')}>
                {project.result && <p className="whitespace-pre-line">{text(project.result)}</p>}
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
              <Section id={SECTION_IDS.lessons} title={t('projects.sections.lessons')}>
                <p className="whitespace-pre-line">{text(project.lessons)}</p>
              </Section>
            )}
          </article>
        </div>
      )}

      <footer className="flex flex-wrap gap-3 border-t pt-6">
        {next && (
          <Link
            to={`/projets/${next.slug}`}
            className={`flex min-w-0 flex-[1_1_260px] flex-col rounded-xl bg-card p-4 hover:bg-accent ${focusRing}`}
          >
            <span className="text-sm text-muted-foreground">{t('projects.next')}</span>
            <span className="flex items-center gap-1.5 font-bold break-words">
              {next.title}
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </span>
          </Link>
        )}
        <Link
          to="/contact"
          className={`flex min-w-0 flex-[1_1_260px] flex-col rounded-xl bg-primary p-4 text-primary-foreground hover:bg-primary-hover ${focusRing}`}
        >
          <span className="text-sm">{t('projectPage.talk')}</span>
          <span className="flex items-center gap-1.5 font-bold">
            {t('projectPage.send')}
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </span>
        </Link>
      </footer>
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
