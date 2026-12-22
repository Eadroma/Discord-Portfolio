import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowDown, ArrowUp, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Localized, Profile, Project } from '@/content/profile';
import { PROFILE_LIMITS } from '@/lib/profileSchema';
import { Field, ListField, LocalizedField, Section } from './fields';

interface ProjectsEditorProps {
  projects: Project[];
  patch: (edit: (draft: Profile) => void) => void;
  errorAt: (path: string) => string | undefined;
  /** True when some field under this path prefix has an error (to flag a folded project). */
  hasErrorsUnder: (prefix: string) => boolean;
}

const iconButton = 'size-11 shrink-0 text-muted-foreground hover:text-foreground';
const empty = (): Localized => ({ en: '', fr: '' });

const ProjectsEditor: React.FC<ProjectsEditorProps> = ({
  projects,
  patch,
  errorAt,
  hasErrorsUnder,
}) => {
  const { t } = useTranslation();
  const localizedErrors = (path: string) => ({
    en: errorAt(`${path}.en`) ?? errorAt(path),
    fr: errorAt(`${path}.fr`),
  });
  // A summary too long for its pinned card says how long it may be.
  const summaryErrors = (path: string) => {
    const errors = localizedErrors(path);
    const tooLong = t('admin.issues.tooLong');
    const clear = (error?: string) =>
      error === tooLong ? t('admin.issues.summaryTooLong', { max: PROFILE_LIMITS.summary }) : error;
    return { en: clear(errors.en), fr: clear(errors.fr) };
  };
  // Every edit goes through the draft's own projects array, created on first use.
  const editProjects = (edit: (list: Project[]) => void) =>
    patch((d) => {
      d.projects ??= [];
      edit(d.projects);
    });

  return (
    <Section id="admin-projects" title={t('admin.sections.projects')}>
      <p className="-mt-3 text-sm text-muted-foreground">{t('admin.hints.projects')}</p>
      {errorAt('projects') && (
        <p className="text-sm text-destructive-text">{errorAt('projects')}</p>
      )}

      <ol className="flex flex-col gap-3">
        {projects.map((project, i) => {
          const at = `projects.${i}`;
          const edit = (change: (p: Project) => void) => editProjects((list) => change(list[i]));
          const name = project.title || t('admin.newProject');
          const statusError = errorAt(`${at}.projectStatus`);

          return (
            <li key={i} className="rounded-lg border bg-secondary/40">
              <details className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                  {i < 3 && (
                    <span className="rounded bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
                      {t('admin.pinned')}
                    </span>
                  )}
                  {hasErrorsUnder(`${at}.`) && (
                    <span className="flex items-center gap-1 text-sm font-semibold text-destructive-text">
                      <AlertCircle className="size-4" aria-hidden="true" />
                      {t('admin.hasErrors')}
                    </span>
                  )}
                </summary>

                <div className="flex flex-col gap-5 border-t p-4">
                  <div className="flex flex-wrap gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className={iconButton}
                      aria-label={t('admin.actions.moveUp', { name })}
                      disabled={i === 0}
                      onClick={() =>
                        editProjects((list) => list.splice(i - 1, 0, ...list.splice(i, 1)))
                      }
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={iconButton}
                      aria-label={t('admin.actions.moveDown', { name })}
                      disabled={i === projects.length - 1}
                      onClick={() =>
                        editProjects((list) => list.splice(i + 1, 0, ...list.splice(i, 1)))
                      }
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`${iconButton} ml-auto hover:text-destructive`}
                      aria-label={t('admin.actions.remove', { name })}
                      onClick={() => editProjects((list) => list.splice(i, 1))}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field
                      id={`${at}-title`}
                      label={t('admin.fields.projectTitle')}
                      value={project.title}
                      onChange={(v) => edit((p) => (p.title = v))}
                      error={errorAt(`${at}.title`)}
                    />
                    <Field
                      id={`${at}-slug`}
                      label={t('admin.fields.slug')}
                      hint={t('admin.hints.slug', { slug: project.slug || '…' })}
                      value={project.slug}
                      onChange={(v) => edit((p) => (p.slug = v))}
                      error={errorAt(`${at}.slug`)}
                    />
                    <Field
                      id={`${at}-repo`}
                      label={t('admin.fields.repo')}
                      value={project.repo}
                      onChange={(v) => edit((p) => (p.repo = v))}
                      error={errorAt(`${at}.repo`)}
                    />
                  </div>

                  <LocalizedField
                    id={`${at}-summary`}
                    label={t('admin.fields.summary')}
                    hint={t('admin.hints.summary', {
                      max: PROFILE_LIMITS.summary,
                      en: project.summary.en.trim().length,
                      fr: project.summary.fr.trim().length,
                    })}
                    value={project.summary}
                    onChange={(v) => edit((p) => (p.summary = v))}
                    errors={summaryErrors(`${at}.summary`)}
                    multiline
                  />

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <ListField
                      id={`${at}-stack`}
                      label={t('admin.fields.stack')}
                      hint={t('admin.hints.stack')}
                      value={project.stack}
                      onChange={(v) => edit((p) => (p.stack = v))}
                      error={errorAt(`${at}.stack`)}
                    />
                    <Field
                      id={`${at}-demo`}
                      type="url"
                      label={t('admin.fields.demo')}
                      value={project.demo ?? ''}
                      onChange={(v) => edit((p) => (p.demo = v))}
                      error={errorAt(`${at}.demo`)}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                    <LocalizedField
                      id={`${at}-role`}
                      label={t('admin.fields.role')}
                      value={project.role ?? empty()}
                      onChange={(v) => edit((p) => (p.role = v))}
                      errors={localizedErrors(`${at}.role`)}
                    />
                    <LocalizedField
                      id={`${at}-period`}
                      label={t('admin.fields.period')}
                      value={project.period ?? empty()}
                      onChange={(v) => edit((p) => (p.period = v))}
                      errors={localizedErrors(`${at}.period`)}
                    />
                  </div>

                  <div className="flex max-w-xs flex-col gap-1.5">
                    <label htmlFor={`${at}-projectStatus`} className="text-sm font-semibold">
                      {t('projects.projectStatus.label')}
                    </label>
                    <select
                      id={`${at}-projectStatus`}
                      value={project.projectStatus ?? ''}
                      onChange={(e) => {
                        const value = e.target.value;
                        edit((p) => {
                          if (value === 'ongoing' || value === 'done') p.projectStatus = value;
                          else delete p.projectStatus;
                        });
                      }}
                      aria-invalid={statusError ? true : undefined}
                      aria-describedby={statusError ? `${at}-projectStatus-error` : undefined}
                      className="h-11 rounded-md border border-input bg-secondary px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
                    >
                      {/* An unknown value gets its own blank option, so picking any listed one fires change. */}
                      {!['', 'ongoing', 'done'].includes(project.projectStatus ?? '') && (
                        <option value={project.projectStatus} disabled />
                      )}
                      <option value="">{t('projects.projectStatus.none')}</option>
                      <option value="ongoing">{t('projects.projectStatus.ongoing')}</option>
                      <option value="done">{t('projects.projectStatus.done')}</option>
                    </select>
                    {statusError && (
                      <p id={`${at}-projectStatus-error`} className="text-sm text-destructive-text">
                        {statusError}
                      </p>
                    )}
                  </div>

                  <LocalizedField
                    id={`${at}-problem`}
                    label={t('projects.sections.problem')}
                    value={project.problem ?? empty()}
                    onChange={(v) => edit((p) => (p.problem = v))}
                    errors={localizedErrors(`${at}.problem`)}
                    multiline
                  />

                  <fieldset className="flex flex-col gap-3">
                    <legend className="mb-2 text-base font-bold">
                      {t('projects.sections.choices')}
                    </legend>
                    {(project.choices ?? []).map((choice, j) => (
                      <div key={j} className="flex flex-col gap-3 rounded-lg border bg-card p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-primary">
                            {t('projects.choice', { n: j + 1 })}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={`${iconButton} hover:text-destructive`}
                            aria-label={t('admin.actions.remove', {
                              name: t('projects.choice', { n: j + 1 }),
                            })}
                            onClick={() => edit((p) => p.choices?.splice(j, 1))}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                        <LocalizedField
                          id={`${at}-choice-${j}-title`}
                          label={t('admin.fields.choiceTitle')}
                          value={choice.title}
                          onChange={(v) => edit((p) => p.choices && (p.choices[j].title = v))}
                          errors={localizedErrors(`${at}.choices.${j}.title`)}
                        />
                        <LocalizedField
                          id={`${at}-choice-${j}-text`}
                          label={t('admin.fields.choiceText')}
                          value={choice.text}
                          onChange={(v) => edit((p) => p.choices && (p.choices[j].text = v))}
                          errors={localizedErrors(`${at}.choices.${j}.text`)}
                          multiline
                        />
                      </div>
                    ))}
                    <Button
                      variant="secondary"
                      className="h-11 self-start"
                      onClick={() =>
                        edit((p) => (p.choices ??= []).push({ title: empty(), text: empty() }))
                      }
                    >
                      <Plus aria-hidden="true" />
                      {t('admin.actions.addChoice')}
                    </Button>
                  </fieldset>

                  <LocalizedField
                    id={`${at}-result`}
                    label={t('projects.sections.result')}
                    value={project.result ?? empty()}
                    onChange={(v) => edit((p) => (p.result = v))}
                    errors={localizedErrors(`${at}.result`)}
                    multiline
                  />
                  <LocalizedField
                    id={`${at}-lessons`}
                    label={t('projects.sections.lessons')}
                    value={project.lessons ?? empty()}
                    onChange={(v) => edit((p) => (p.lessons = v))}
                    errors={localizedErrors(`${at}.lessons`)}
                    multiline
                  />

                  <fieldset className="flex flex-col gap-3">
                    <legend className="mb-1 text-base font-bold">{t('admin.fields.images')}</legend>
                    <p className="text-sm text-muted-foreground">{t('admin.hints.images')}</p>
                    {(project.images ?? []).map((image, j) => (
                      <div key={j} className="flex flex-col gap-3 rounded-lg border bg-card p-3">
                        <div className="flex items-end gap-2">
                          <div className="min-w-0 flex-1">
                            <Field
                              id={`${at}-image-${j}-src`}
                              label={t('admin.fields.imageSrc')}
                              value={image.src}
                              onChange={(v) => edit((p) => p.images && (p.images[j].src = v))}
                              error={errorAt(`${at}.images.${j}.src`)}
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={`${iconButton} hover:text-destructive`}
                            aria-label={t('admin.actions.remove', { name: image.src || '…' })}
                            onClick={() => edit((p) => p.images?.splice(j, 1))}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                        <LocalizedField
                          id={`${at}-image-${j}-alt`}
                          label={t('admin.fields.imageAlt')}
                          value={image.alt}
                          onChange={(v) => edit((p) => p.images && (p.images[j].alt = v))}
                          errors={localizedErrors(`${at}.images.${j}.alt`)}
                        />
                      </div>
                    ))}
                    <Button
                      variant="secondary"
                      className="h-11 self-start"
                      onClick={() => edit((p) => (p.images ??= []).push({ src: '', alt: empty() }))}
                    >
                      <Plus aria-hidden="true" />
                      {t('admin.actions.addImage')}
                    </Button>
                  </fieldset>
                </div>
              </details>
            </li>
          );
        })}
      </ol>

      <Button
        variant="secondary"
        className="h-11 self-start"
        onClick={() =>
          editProjects((list) =>
            list.push({ slug: '', repo: '', title: '', summary: empty(), stack: [] }),
          )
        }
      >
        <Plus aria-hidden="true" />
        {t('admin.actions.addProject')}
      </Button>
    </Section>
  );
};

export default ProjectsEditor;
