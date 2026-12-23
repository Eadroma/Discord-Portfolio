import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import type { Localized } from '@/content/profile';
import { cn } from '@/lib/utils';

const control =
  'w-full border-input bg-secondary text-base placeholder:text-muted-foreground aria-invalid:border-destructive';

// Fields whose counter is past its limit, by issue path (or id), reported through OverLimitProvider.
const OverLimit = createContext<((id: string, over: boolean) => void) | null>(null);

/**
 * Gives `onChange` the fields with a counter (maxLength) below it that are past their limit: their
 * `path` ("status.fr"), or their id when they have none. Empty when all are within their limit.
 */
export const OverLimitProvider: React.FC<{
  onChange: (over: ReadonlySet<string>) => void;
  children: React.ReactNode;
}> = ({ onChange, children }) => {
  const ids = useRef(new Set<string>());
  const report = useCallback(
    (id: string, over: boolean) => {
      if (over) ids.current.add(id);
      else ids.current.delete(id);
      onChange(new Set(ids.current));
    },
    [onChange],
  );
  return <OverLimit.Provider value={report}>{children}</OverLimit.Provider>;
};

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  multiline?: boolean;
  type?: 'text' | 'email' | 'tel' | 'url' | 'date';
  placeholder?: string;
  lang?: string;
  /** Issue path of the value ("status.fr"): an over-limit counter lights its section in the nav. */
  path?: string;
  /** Shows an "n / max" counter under the field; past max the field is invalid. */
  maxLength?: number;
}

export const Field: React.FC<FieldProps> = ({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  multiline = false,
  type = 'text',
  placeholder,
  lang,
  path,
  maxLength,
}) => {
  const { t } = useTranslation();
  // Trimmed, like validateProfile counts it.
  const count = value.trim().length;
  const tooLong = maxLength !== undefined && count > maxLength;
  const reportOverLimit = useContext(OverLimit);
  useEffect(() => {
    if (!reportOverLimit || !tooLong) return;
    const key = path ?? id;
    reportOverLimit(key, true);
    return () => {
      reportOverLimit(key, false);
    };
  }, [reportOverLimit, path, id, tooLong]);
  const describedBy =
    [
      error ? `${id}-error` : hint ? `${id}-hint` : undefined,
      maxLength === undefined ? undefined : `${id}-count`,
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  const shared = {
    id,
    value,
    placeholder,
    lang,
    'aria-invalid': error || tooLong ? true : undefined,
    'aria-describedby': describedBy,
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          rows={4}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            control,
            'resize-y rounded-md border p-3 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
          )}
        />
      ) : (
        <Input
          {...shared}
          type={type}
          onChange={(e) => onChange(e.target.value)}
          className={control}
        />
      )}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive-text">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )
      )}
      {/* With an error shown, the counter drops its own "Too long.": a screen reader hears it once. */}
      {maxLength !== undefined && (
        <p
          id={`${id}-count`}
          className={cn(
            'text-sm tabular-nums',
            tooLong ? 'text-destructive-text' : 'text-muted-foreground',
          )}
        >
          {t(tooLong && !error ? 'adminStatus.tooLong' : 'adminStatus.count', {
            count,
            max: maxLength,
          })}
        </p>
      )}
    </div>
  );
};

/** "Rust, Tauri," → ["Rust", "Tauri", ""]: validateProfile drops the empty items. */
const splitList = (text: string): string[] => text.split(',').map((s) => s.trimStart());

interface ListFieldProps extends Omit<FieldProps, 'value' | 'onChange' | 'multiline' | 'type'> {
  value: readonly string[];
  onChange: (value: string[]) => void;
}

/**
 * A comma-separated list in one text field. It keeps the text as typed: rebuilding it from the list
 * ("a,b" → "a, b") would change the value under the cursor and send the cursor to the end.
 */
export const ListField: React.FC<ListFieldProps> = ({ value, onChange, ...field }) => {
  const [text, setText] = useState(() => value.join(', '));
  // The last list this field sent. Any other list came from outside (a reload, a removed row):
  // show it as is. Comparing the text with the list instead loops on an item holding a comma.
  // Same items count as the same list: the admin draft is cloned on every edit of any field.
  const emitted = useRef(value);
  const sent = emitted.current;
  const inSync =
    value === sent || (value.length === sent.length && value.every((item, i) => item === sent[i]));

  return (
    <Field
      {...field}
      value={inSync ? text : value.join(', ')}
      onChange={(next) => {
        const list = splitList(next);
        emitted.current = list;
        setText(next);
        onChange(list);
      }}
    />
  );
};

interface LocalizedFieldProps {
  id: string;
  label: string;
  value: Localized;
  onChange: (value: Localized) => void;
  errors: { en?: string; fr?: string };
  multiline?: boolean;
  hint?: string;
  /** Character limit of each language, shown as a counter. */
  maxLength?: number;
  /** Issue path of the value ("status"); each language adds ".fr" or ".en". */
  path?: string;
}

/** French and English side by side from md (768 px), stacked below. */
export const LocalizedField: React.FC<LocalizedFieldProps> = ({
  id,
  label,
  value,
  onChange,
  errors,
  multiline,
  hint,
  maxLength,
  path,
}) => {
  const { t } = useTranslation();

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-base font-bold">{label}</legend>
      {hint && <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field
          id={`${id}-fr`}
          path={path && `${path}.fr`}
          label={t('admin.lang.fr')}
          lang="fr"
          value={value.fr}
          onChange={(fr) => onChange({ ...value, fr })}
          error={errors.fr}
          multiline={multiline}
          maxLength={maxLength}
        />
        <Field
          id={`${id}-en`}
          path={path && `${path}.en`}
          label={t('admin.lang.en')}
          lang="en"
          value={value.en}
          onChange={(en) => onChange({ ...value, en })}
          error={errors.en}
          multiline={multiline}
          maxLength={maxLength}
        />
      </div>
    </fieldset>
  );
};

export const Section: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({
  id,
  title,
  children,
}) => (
  <section aria-labelledby={id} className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
    <h2 id={id} className="mb-5 text-lg font-extrabold">
      {title}
    </h2>
    <div className="flex flex-col gap-6">{children}</div>
  </section>
);
