import { CONTACT_LIMITS, validateContact } from '../lib/contact';
import type { ContactError, ContactInput } from '../lib/contact';

export type ContactField = 'name' | 'email' | 'message';

export const SUBJECTS = ['job', 'mission', 'hello'] as const;

/** What the visitor is writing: a sent message starts a new draft, with no subject. */
export interface Draft {
  message: string;
  subject: (typeof SUBJECTS)[number] | null;
}

export const NEW_DRAFT: Draft = { message: '', subject: null };

const FIELDS: ContactField[] = ['name', 'email', 'message'];

/** The field an error from validateContact belongs to, so the error shows under it. */
export function errorField(error: ContactError, input: ContactInput): ContactField {
  switch (error) {
    case 'missingName':
      return 'name';
    case 'missingContact':
    case 'invalidEmail':
      return 'email';
    case 'missingMessage':
      return 'message';
    case 'tooLong':
      return FIELDS.find((key) => input[key].length > CONTACT_LIMITS[key]) ?? 'message';
  }
}

/**
 * Validates the form and puts the subject line at the top of the message, in the browser,
 * so the server and its format stay unchanged.
 */
export function prepareContact(
  input: ContactInput,
  subjectLine: string,
): { error: ContactError; field: ContactField } | { input: ContactInput } {
  const message = subjectLine ? `${subjectLine}\n\n${input.message}` : input.message;
  const withSubject = { ...input, message };
  // The raw message first: a subject alone is not a message. Then the full one, for its length.
  const error = validateContact(input) ?? validateContact(withSubject);
  if (error) return { error, field: errorField(error, withSubject) };
  return { input: withSubject };
}

/**
 * Runs `task` unless one is already running. Enter calls requestSubmit(), which the
 * disabled send button does not stop, so the form itself must refuse a second send.
 */
export async function exclusive(
  busy: { current: boolean },
  task: () => Promise<void>,
): Promise<void> {
  if (busy.current) return;
  busy.current = true;
  try {
    await task();
  } finally {
    busy.current = false;
  }
}
