import type { ReactNode } from 'react';

// Empty: nothing, '' or blanks, an empty array, or a { en, fr } with a blank language (it would render a hole there).
const isFilled = (value: unknown): boolean => {
  if (value == null || typeof value === 'boolean') return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.some(isFilled);
  if (typeof value === 'object' && 'en' in value && 'fr' in value) {
    return isFilled(value.en) && isFilled(value.fr);
  }
  return true;
};

interface SlotProps {
  /** Shown in development only, already translated with t(). */
  label: string;
  block?: boolean;
  children?: ReactNode;
}

/** Place for content still to write: renders its children, a dashed hint in development, nothing in production. */
const Slot = ({ label, block = false, children }: SlotProps) => {
  if (isFilled(children)) return <>{children}</>;
  if (!import.meta.env.DEV) return null;
  const Tag = block ? 'p' : 'span';
  return (
    <Tag
      className={
        block
          ? 'text-body text-muted-foreground block rounded-[10px] border border-dashed border-border px-4 py-3.5 italic'
          : 'text-muted-foreground inline-block rounded-md border border-dashed border-border px-1.5 italic'
      }
    >
      {label}
    </Tag>
  );
};

// A static, not a named export, so the file still only exports a component (react-refresh lint).
Slot.isFilled = isFilled;

export default Slot;
