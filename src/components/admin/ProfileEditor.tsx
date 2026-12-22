import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { localize, type Experience, type Profile } from '@/content/profile';
import { PROFILE_LIMITS } from '@/lib/profileSchema';
import { Field, ListField, LocalizedField, Section } from './fields';
import ProjectsEditor from './ProjectsEditor';

interface ProfileEditorProps {
  draft: Profile;
  /** Applies an edit to a copy of the draft. */
  patch: (edit: (draft: Profile) => void) => void;
  /** Translated error for a field path ("experiences.1.endDate"), if any. */
  errorAt: (path: string) => string | undefined;
  /** True when a field under this path prefix has an error. */
  hasErrorsUnder: (prefix: string) => boolean;
}

const iconButton = 'size-11 shrink-0 text-muted-foreground hover:text-foreground';

function move(list: unknown[], from: number, to: number) {
  list.splice(to, 0, ...list.splice(from, 1));
}

/** The profile header's status bubble (PersonalCard), fed by the draft: avatar, name, French status. */
const StatusPreview: React.FC<{ draft: Profile }> = ({ draft }) => {
  const { t } = useTranslation();
  const status = draft.status ? localize(draft.status, 'fr').trim() : '';

  return (
    <section
      aria-labelledby="status-preview"
      className="overflow-hidden rounded-xl border bg-popover"
    >
      {/* Draft colors in style, not classes: they are data. */}
      <div
        aria-hidden="true"
        className="h-16"
        style={{
          backgroundImage: `linear-gradient(to bottom right, ${draft.theme.primary}, ${draft.theme.accent})`,
        }}
      />
      <div className="flex flex-col gap-2 px-4 pb-4">
        <img
          src="/icon.png"
          alt=""
          width={56}
          height={56}
          className="-mt-7 size-14 rounded-full border-4 border-popover bg-popover object-cover"
        />
        <h3
          id="status-preview"
          className="text-xs font-bold tracking-wider text-muted-foreground uppercase"
        >
          {t('adminStatus.preview')}
        </h3>
        <p className="text-lg font-extrabold break-words">{draft.name}</p>
        {status && (
          <p
            lang="fr"
            className="w-fit max-w-full rounded-[4px_14px_14px_14px] bg-secondary px-3.5 py-2.5 text-body font-medium break-words"
          >
            {status}
          </p>
        )}
      </div>
    </section>
  );
};

const ProfileEditor: React.FC<ProfileEditorProps> = ({ draft, patch, errorAt, hasErrorsUnder }) => {
  const { t } = useTranslation();
  const localizedErrors = (path: string) => ({
    en: errorAt(`${path}.en`) ?? errorAt(path),
    fr: errorAt(`${path}.fr`),
  });

  return (
    <div className="flex flex-col gap-4">
      <Section id="admin-profile" title={t('admin.sections.profile')}>
        <Field
          id="name"
          label={t('admin.fields.name')}
          value={draft.name}
          onChange={(v) => patch((d) => (d.name = v))}
          error={errorAt('name')}
        />
        <LocalizedField
          id="jobTitle"
          label={t('admin.fields.jobTitle')}
          value={draft.jobTitle}
          onChange={(v) => patch((d) => (d.jobTitle = v))}
          errors={localizedErrors('jobTitle')}
        />
        <LocalizedField
          id="status"
          label={t('admin.fields.status')}
          hint={t('admin.hints.status')}
          value={draft.status ?? { en: '', fr: '' }}
          onChange={(v) => patch((d) => (d.status = v))}
          errors={localizedErrors('status')}
          maxLength={PROFILE_LIMITS.status}
        />
        <Field
          id="yearsOfExperience"
          label={t('admin.fields.yearsOfExperience')}
          hint={t('admin.hints.yearsOfExperience')}
          value={draft.yearsOfExperience === undefined ? '' : String(draft.yearsOfExperience)}
          // Digits only, so the field never holds a value Number() cannot read.
          onChange={(v) =>
            patch((d) => {
              const digits = v.replace(/\D/g, '');
              if (digits) d.yearsOfExperience = Number(digits);
              else delete d.yearsOfExperience;
            })
          }
          error={errorAt('yearsOfExperience')}
        />
        <LocalizedField
          id="location"
          label={t('admin.fields.location')}
          value={draft.location}
          onChange={(v) => patch((d) => (d.location = v))}
          errors={localizedErrors('location')}
        />
        <LocalizedField
          id="description"
          label={t('admin.fields.description')}
          value={draft.description}
          onChange={(v) => patch((d) => (d.description = v))}
          errors={localizedErrors('description')}
          multiline
        />
        <StatusPreview draft={draft} />
      </Section>

      <Section id="admin-contact" title={t('admin.sections.contact')}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="email"
            type="email"
            label={t('admin.fields.email')}
            value={draft.email}
            onChange={(v) => patch((d) => (d.email = v))}
            error={errorAt('email')}
          />
          <Field
            id="phone"
            type="tel"
            label={t('admin.fields.phone')}
            value={draft.phone}
            onChange={(v) => patch((d) => (d.phone = v))}
            error={errorAt('phone')}
          />
          <Field
            id="linkedin"
            type="url"
            label={t('admin.fields.linkedin')}
            value={draft.socials.linkedin}
            onChange={(v) => patch((d) => (d.socials.linkedin = v))}
            error={errorAt('socials.linkedin')}
          />
          <Field
            id="github"
            label={t('admin.fields.github')}
            hint={t('admin.hints.github')}
            value={draft.socials.github}
            onChange={(v) => patch((d) => (d.socials.github = v))}
            error={errorAt('socials.github')}
          />
          <ListField
            id="hiddenRepos"
            label={t('admin.fields.hiddenRepos')}
            hint={t('admin.hints.hiddenRepos')}
            value={draft.hiddenRepos ?? []}
            onChange={(v) => patch((d) => (d.hiddenRepos = v))}
            error={
              errorAt('hiddenRepos') ??
              draft.hiddenRepos?.map((_, i) => errorAt(`hiddenRepos.${String(i)}`)).find(Boolean)
            }
          />
          <Field
            id="discord"
            label={t('admin.fields.discord')}
            hint={t('admin.hints.discord')}
            value={draft.socials.discord ?? ''}
            onChange={(v) => patch((d) => (d.socials.discord = v))}
            error={errorAt('socials.discord')}
          />
        </div>
      </Section>

      <Section id="admin-theme" title={t('admin.sections.theme')}>
        {/* Live preview with the draft colors; style, not classes: they are data. */}
        <div
          aria-hidden="true"
          className="h-20 rounded-lg"
          style={{
            backgroundImage: `linear-gradient(to bottom right, ${draft.theme.primary}, ${draft.theme.accent})`,
          }}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(['primary', 'accent'] as const).map((key) => (
            <div key={key} className="flex flex-col gap-1.5">
              <label htmlFor={`theme-${key}`} className="text-sm font-semibold">
                {t(`admin.fields.${key}`)}
              </label>
              <div className="flex items-center gap-3">
                <input
                  id={`theme-${key}`}
                  type="color"
                  value={draft.theme[key]}
                  onChange={(e) => patch((d) => (d.theme[key] = e.target.value))}
                  className="h-11 w-16 cursor-pointer rounded-md border bg-secondary p-1"
                />
                <span className="text-sm text-muted-foreground uppercase tabular-nums">
                  {draft.theme[key]}
                </span>
              </div>
              {errorAt(`theme.${key}`) && (
                <p className="text-sm text-destructive-text">{errorAt(`theme.${key}`)}</p>
              )}
            </div>
          ))}
        </div>
      </Section>

      <Section id="admin-skills" title={t('admin.sections.skills')}>
        {errorAt('skills') && <p className="text-sm text-destructive-text">{errorAt('skills')}</p>}
        <ol className="flex flex-col gap-3">
          {draft.skills.map((skill, i) => (
            <li
              // Rows have no id; an index key is fine for a short list edited in place.
              key={i}
              className="grid grid-cols-1 items-end gap-3 rounded-lg bg-secondary/50 p-3 sm:grid-cols-[1fr_auto]"
            >
              <Field
                id={`skill-${i}-name`}
                label={t('admin.fields.skillName')}
                value={skill.name}
                onChange={(v) => patch((d) => (d.skills[i] = { ...d.skills[i], name: v }))}
                error={errorAt(`skills.${i}.name`)}
              />
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className={iconButton}
                  aria-label={t('admin.actions.moveUp', { name: skill.name })}
                  disabled={i === 0}
                  onClick={() => patch((d) => move(d.skills, i, i - 1))}
                >
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={iconButton}
                  aria-label={t('admin.actions.moveDown', { name: skill.name })}
                  disabled={i === draft.skills.length - 1}
                  onClick={() => patch((d) => move(d.skills, i, i + 1))}
                >
                  <ArrowDown aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`${iconButton} hover:text-destructive`}
                  aria-label={t('admin.actions.remove', { name: skill.name })}
                  onClick={() => patch((d) => d.skills.splice(i, 1))}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
        <Button
          variant="secondary"
          className="h-11 self-start"
          onClick={() => patch((d) => d.skills.push({ name: '' }))}
        >
          <Plus aria-hidden="true" />
          {t('admin.actions.addSkill')}
        </Button>
      </Section>

      <Section id="admin-experiences" title={t('admin.sections.experiences')}>
        <p className="-mt-3 text-sm text-muted-foreground">{t('admin.hints.experiences')}</p>
        <ol className="flex flex-col gap-4">
          {draft.experiences.map((experience, i) => {
            const editExperience = (edit: (e: Experience) => void) =>
              patch((d) => edit(d.experiences[i]));
            return (
              <li key={i} className="flex flex-col gap-4 rounded-lg border bg-secondary/40 p-4">
                <div className="flex items-end gap-3">
                  <div className="min-w-0 flex-1">
                    <Field
                      id={`exp-${i}-company`}
                      label={t('admin.fields.company')}
                      value={experience.company}
                      onChange={(v) => editExperience((e) => (e.company = v))}
                      error={errorAt(`experiences.${i}.company`)}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={`${iconButton} hover:text-destructive`}
                    aria-label={t('admin.actions.remove', { name: experience.company })}
                    onClick={() => patch((d) => d.experiences.splice(i, 1))}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                <LocalizedField
                  id={`exp-${i}-position`}
                  label={t('admin.fields.position')}
                  value={experience.position}
                  onChange={(v) => editExperience((e) => (e.position = v))}
                  errors={localizedErrors(`experiences.${i}.position`)}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field
                    id={`exp-${i}-start`}
                    type="date"
                    label={t('admin.fields.startDate')}
                    value={experience.startDate}
                    onChange={(v) => editExperience((e) => (e.startDate = v))}
                    error={errorAt(`experiences.${i}.startDate`)}
                  />
                  <Field
                    id={`exp-${i}-end`}
                    type="date"
                    label={t('admin.fields.endDate')}
                    hint={t('admin.hints.endDate')}
                    value={experience.endDate ?? ''}
                    onChange={(v) => editExperience((e) => (e.endDate = v || null))}
                    error={errorAt(`experiences.${i}.endDate`)}
                  />
                </div>
                <LocalizedField
                  id={`exp-${i}-description`}
                  label={t('admin.fields.expDescription')}
                  value={experience.description ?? { en: '', fr: '' }}
                  onChange={(v) => editExperience((e) => (e.description = v))}
                  errors={localizedErrors(`experiences.${i}.description`)}
                  multiline
                />
                <ListField
                  id={`exp-${i}-stack`}
                  label={t('admin.fields.stack')}
                  hint={t('admin.hints.stack')}
                  value={experience.stack ?? []}
                  onChange={(v) => editExperience((e) => (e.stack = v))}
                  error={
                    errorAt(`experiences.${i}.stack`) ??
                    experience.stack
                      ?.map((_, j) => errorAt(`experiences.${i}.stack.${String(j)}`))
                      .find(Boolean)
                  }
                />
                <LocalizedField
                  id={`exp-${i}-highlight`}
                  label={t('admin.fields.highlight')}
                  hint={t('admin.hints.highlight')}
                  value={experience.highlight ?? { en: '', fr: '' }}
                  onChange={(v) => editExperience((e) => (e.highlight = v))}
                  errors={localizedErrors(`experiences.${i}.highlight`)}
                />
              </li>
            );
          })}
        </ol>
        <Button
          variant="secondary"
          className="h-11 self-start"
          onClick={() =>
            patch((d) =>
              d.experiences.unshift({
                company: '',
                position: { en: '', fr: '' },
                startDate: '',
                endDate: null,
              }),
            )
          }
        >
          <Plus aria-hidden="true" />
          {t('admin.actions.addExperience')}
        </Button>
      </Section>

      <ProjectsEditor
        projects={draft.projects ?? []}
        patch={patch}
        errorAt={errorAt}
        hasErrorsUnder={hasErrorsUnder}
      />
    </div>
  );
};

export default ProfileEditor;
