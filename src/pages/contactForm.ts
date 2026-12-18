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

/** A slow server must not leave the visitor waiting forever: past this, the send counts as failed. */
export const SEND_TIMEOUT = 15_000;
/** "Delivered", then the typing dots after 400 ms, then the auto reply 1.4 s later. */
export const TYPING_DELAY = 400;
export const AUTO_REPLY_DELAY = TYPING_DELAY + 1400;

/** `invalid`: the server refused the fields (400), so an email would not help. */
export type SendResult = 'sent' | 'failed' | 'tooMany' | 'invalid';

/** Posts a checked message. Never throws: a network error or the timeout is a failed send. */
export async function postContact(body: unknown, token: string | null): Promise<SendResult> {
  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(SEND_TIMEOUT),
    });
    if (response.ok) return 'sent';
    if (response.status === 400) return 'invalid';
    return response.status === 429 ? 'tooMany' : 'failed';
  } catch (error) {
    console.error('Failed to send message:', error);
    return 'failed';
  }
}

/**
 * The failed bubble holding exactly this message (subject line included), if any: sending the
 * same text again retries that bubble rather than showing the message twice.
 */
export function failedTwin<T extends { status: string; body?: { message: string } }>(
  thread: T[],
  message: string,
): T | undefined {
  return thread.find((e) => e.status === 'failed' && e.body?.message === message);
}
