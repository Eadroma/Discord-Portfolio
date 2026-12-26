/** The subjects a visitor can pick, and how each one reads in the Discord message. */
export const CONTACT_SUBJECTS = {
  job: 'Job offer',
  mission: 'Freelance project',
  hello: 'Hello',
} as const;

export type ContactSubject = keyof typeof CONTACT_SUBJECTS;

export function isContactSubject(value: unknown): value is ContactSubject {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CONTACT_SUBJECTS, value);
}

export interface ContactInput {
  name: string;
  email: string;
  phone: string;
  message: string;
  /** Sent apart from the message, so it never counts in the message's length. */
  subject?: ContactSubject;
}

// Discord rejects webhook content over 2000 chars. These keep a normal message under it; escaping can
// lengthen the name and email, so the server checks the final length too (api/contact.ts).
export const CONTACT_LIMITS = { name: 100, email: 200, phone: 40, message: 1500 } as const;
type LimitedField = keyof typeof CONTACT_LIMITS;

export const CONTACT_ERRORS = [
  'missingName',
  'missingContact',
  'missingMessage',
  'invalidEmail',
  'invalidPhone',
  'tooLong',
] as const;
export type ContactError = (typeof CONTACT_ERRORS)[number];

/**
 * A phone number: trimmed, then once spaces (plain, no-break U+00A0, narrow no-break U+202F),
 * dots, hyphens and parentheses are removed, an optional leading "+" then 6 to 15 digits
 * (a tolerant E.164). Trimming drops any surrounding whitespace, line breaks included, so a
 * valid value may end with one: use the trimmed value. Once trimmed, it holds only digits, "+",
 * those spaces, ".", "-", "(" and ")": no letters, no line break, no markup.
 */
export function isPhone(value: string): boolean {
  return /^\+?\d{6,15}$/.test(value.trim().replace(/[ \u00a0\u202f.()-]/g, ''));
}

export function validateContact(input: ContactInput): ContactError | null {
  if (!input.name.trim()) return 'missingName';
  if (!input.email.trim() && !input.phone.trim()) return 'missingContact';
  if (!input.message.trim()) return 'missingMessage';
  if (input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
    return 'invalidEmail';
  for (const key of Object.keys(CONTACT_LIMITS) as LimitedField[]) {
    if (input[key].length > CONTACT_LIMITS[key]) return 'tooLong';
  }
  if (input.phone.trim() && !isPhone(input.phone)) return 'invalidPhone';
  return null;
}

/** Longest `mailto:` link we build: some mail clients drop longer ones. */
export const MAILTO_MAX = 1800;

/** The untruncated link, whatever its length. */
function fullMailto(to: string, subject: string, body: string): string {
  // "?", "&" and "#" are valid in the local part but would break the link: encode it, keep "@domain".
  const at = to.lastIndexOf('@');
  const address = `${encodeURIComponent(to.slice(0, at))}${to.slice(at)}`;
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** True when mailtoLink would cut the message: its encoded link is over MAILTO_MAX. */
export function mailtoTruncates(to: string, subject: string, message: string): boolean {
  return fullMailto(to, subject, message).length > MAILTO_MAX;
}

/**
 * A `mailto:` link with the subject and message filled in, for when the form cannot send.
 * Over MAILTO_MAX, the message is cut (by characters, before encoding) and ends with "…".
 */
export function mailtoLink(to: string, subject: string, message: string): string {
  const link = (body: string) => fullMailto(to, subject, body);
  const full = link(message);
  if (full.length <= MAILTO_MAX) return full;
  // Code points, so an emoji is never split; the longest prefix that fits, by bisection.
  const chars = Array.from(message);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (link(`${chars.slice(0, mid).join('')}…`).length <= MAILTO_MAX) low = mid;
    else high = mid - 1;
  }
  return link(`${chars.slice(0, low).join('')}…`);
}
