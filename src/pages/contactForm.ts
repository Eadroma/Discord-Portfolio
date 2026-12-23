import { CONTACT_LIMITS, validateContact } from '../lib/contact';
import type { ContactError, ContactInput, ContactSubject } from '../lib/contact';

export type ContactField = 'name' | 'email' | 'phone' | 'message';

/** The subject buttons, in display order. */
export const SUBJECTS = ['job', 'mission', 'hello'] as const satisfies readonly ContactSubject[];

/** What the visitor is writing: a sent message starts a new draft, with no subject. */
export interface Draft {
  message: string;
  subject: ContactSubject | null;
}

export const NEW_DRAFT: Draft = { message: '', subject: null };

/**
 * sessionStorage: the form kept across a Discord sign-in started from /contact (JSON). Read once on
 * the way back, then removed; also removed after a sent message or a refused return path.
 */
export const CONTACT_DRAFT_KEY = 'contactDraft';
/** Far above any draft the form can produce (limits plus JSON escaping): longer is not ours. */
export const MAX_DRAFT_LENGTH = 10_000;

/** Every field of the form, as typed. */
export interface SavedDraft extends Draft {
  name: string;
  email: string;
  phone: string;
}

// Storage can throw (disabled, quota): the draft is a convenience, losing it is fine.
export function saveContactDraft(draft: SavedDraft): void {
  try {
    sessionStorage.setItem(CONTACT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignored
  }
}

export function clearContactDraft(): void {
  try {
    sessionStorage.removeItem(CONTACT_DRAFT_KEY);
  } catch {
    // ignored
  }
}

/**
 * Reads the saved draft and removes it, so it is restored once. sessionStorage is editable:
 * anything too long or not an object counts as no draft, and a field of the wrong type is empty.
 * Fields are restored as typed, never cut: one over its limit is refused at send time
 * (validateContact's tooLong), as before the sign-in, instead of becoming a different value.
 */
export function takeContactDraft(): SavedDraft | null {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(CONTACT_DRAFT_KEY);
  } catch {
    return null;
  }
  clearContactDraft();
  if (!raw || raw.length > MAX_DRAFT_LENGTH) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const text = (key: ContactField) => {
    const value = record[key];
    return typeof value === 'string' ? value : '';
  };
  const subject = SUBJECTS.find((s) => s === record.subject) ?? null;
  return {
    name: text('name'),
    email: text('email'),
    phone: text('phone'),
    message: text('message'),
    subject,
  };
}

const FIELDS: ContactField[] = ['name', 'email', 'phone', 'message'];

/** The field an error from validateContact belongs to, so the error shows under it. */
export function errorField(error: ContactError, input: ContactInput): ContactField {
  switch (error) {
    case 'missingName':
      return 'name';
    case 'missingContact':
    case 'invalidEmail':
      return 'email';
    case 'invalidPhone':
      return 'phone';
    case 'missingMessage':
      return 'message';
    case 'tooLong':
      return FIELDS.find((key) => input[key].length > CONTACT_LIMITS[key]) ?? 'message';
  }
}

/**
 * Validates the form as the server will. The subject travels in its own field, so the
 * message's length limit counts the message alone.
 */
export function prepareContact(
  input: ContactInput,
): { error: ContactError; field: ContactField } | { input: ContactInput } {
  const error = validateContact(input);
  if (error) return { error, field: errorField(error, input) };
  return { input };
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

/** The message counter shows from 80 % of the limit: until then it is noise. */
export const COUNTER_FROM = Math.floor(CONTACT_LIMITS.message * 0.8);

/** Whether the counter shows, and whether the message has hit the limit (maxLength stops typing there). */
export function messageCounter(length: number): { show: boolean; full: boolean } {
  return { show: length >= COUNTER_FROM, full: length >= CONTACT_LIMITS.message };
}

/** A count as the language writes it: "1 500" in French, "1,500" in English. */
export function formatCount(count: number, language: string | undefined): string {
  return new Intl.NumberFormat(language).format(count);
}

/** Space kept between a revealed element and the bars around it. */
export const REVEAL_GAP = 8;

/**
 * The band an element must fit in to be seen: under the fixed navbar, and above the composer
 * only while it is sticky (`composerTop` null when it sits in the flow and covers nothing).
 */
export function revealView(
  navbarBottom: number,
  composerTop: number | null,
  windowHeight: number,
): { top: number; bottom: number } {
  return {
    top: Math.max(0, navbarBottom),
    bottom: Math.min(windowHeight, composerTop ?? windowHeight),
  };
}

/**
 * How far to scroll so `target` shows whole between `view.top` (under the fixed navbar) and
 * `view.bottom` (above the composer when sticky, else the window bottom: see revealView).
 * `wanted` is a scroll the caller would like anyway (say, to bring the composer on screen): it
 * is kept as far as `target` stays whole. An element taller than the space gets its top under
 * the navbar. Positive scrolls down; 0 when it is already in view and nothing is wanted.
 */
export function revealDelta(
  target: { top: number; bottom: number },
  view: { top: number; bottom: number },
  wanted = 0,
  gap = REVEAL_GAP,
): number {
  const top = view.top + gap;
  const bottom = view.bottom - gap;
  if (target.bottom - target.top > bottom - top) return target.top - top;
  return Math.min(Math.max(wanted, target.bottom - bottom), target.top - top);
}

/**
 * The auto reply goes right after the message it answers, not at the end: a message sent since
 * (failed, say) stays the last one, and keeps its error box. Appended if that message is gone.
 */
export function insertReply<T extends { id: number }>(thread: T[], after: number, reply: T): T[] {
  const at = thread.findIndex((e) => e.id === after);
  if (at < 0) return [...thread, reply];
  return [...thread.slice(0, at + 1), reply, ...thread.slice(at + 1)];
}

/** A slow server must not leave the visitor waiting forever: past this, the send counts as failed. */
export const SEND_TIMEOUT = 15_000;
/** "Delivered", then the typing dots after 400 ms, then the auto reply 1.4 s later. */
export const TYPING_DELAY = 400;
export const AUTO_REPLY_DELAY = TYPING_DELAY + 1400;

/**
 * `invalid`: the server refused the fields (400), so an email would not help.
 * `refused`: any other 4xx but 429 (a 403, say). `failed`: network error, timeout or 5xx.
 */
export type SendResult = 'sent' | 'failed' | 'tooMany' | 'refused' | 'invalid';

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
    if (response.status === 429) return 'tooMany';
    return response.status >= 400 && response.status < 500 ? 'refused' : 'failed';
  } catch (error) {
    console.error('Failed to send message:', error);
    return 'failed';
  }
}

/** What the error box under a failed message says, and whether it offers to retry. */
export interface FailureBox {
  text: 'contact.fallback.text' | 'contact.fallback.tooMany' | 'contact.fallback.refused';
  retry: boolean;
}

/**
 * The error box for a send result, or null when there is none: sent, or refused fields (400),
 * which keep the short "Not sent · Retry" line since an email would be refused too.
 */
export function failureBox(result: SendResult): FailureBox | null {
  switch (result) {
    case 'sent':
    case 'invalid':
      return null;
    // Retrying right away would hit the rate limit again: only email and copy are offered.
    case 'tooMany':
      return { text: 'contact.fallback.tooMany', retry: false };
    case 'refused':
      return { text: 'contact.fallback.refused', retry: true };
    case 'failed':
      return { text: 'contact.fallback.text', retry: true };
  }
}

/**
 * The failed bubble holding exactly this message and subject, if any: sending the same text
 * again retries that bubble rather than showing the message twice.
 */
export function failedTwin<
  T extends { status: string; body?: { message: string; subject?: ContactSubject } },
>(thread: T[], sent: { message: string; subject?: ContactSubject }): T | undefined {
  return thread.find(
    (e) =>
      e.status === 'failed' && e.body?.message === sent.message && e.body.subject === sent.subject,
  );
}
