export interface ContactInput {
  name: string;
  email: string;
  phone: string;
  message: string;
}

// Discord rejects webhook content over 2000 chars; these keep the formatted message under it.
export const CONTACT_LIMITS = { name: 100, email: 200, phone: 40, message: 1500 } as const;

export type ContactError =
  'missingName' | 'missingContact' | 'missingMessage' | 'invalidEmail' | 'tooLong';

export function validateContact(input: ContactInput): ContactError | null {
  if (!input.name.trim()) return 'missingName';
  if (!input.email.trim() && !input.phone.trim()) return 'missingContact';
  if (!input.message.trim()) return 'missingMessage';
  if (input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
    return 'invalidEmail';
  for (const key of Object.keys(CONTACT_LIMITS) as (keyof ContactInput)[]) {
    if (input[key].length > CONTACT_LIMITS[key]) return 'tooLong';
  }
  return null;
}

/** Longest `mailto:` link we build: some mail clients drop longer ones. */
export const MAILTO_MAX = 1800;

/**
 * A `mailto:` link with the subject and message filled in, for when the form cannot send.
 * Over MAILTO_MAX, the message is cut (by characters, before encoding) and ends with "…".
 */
export function mailtoLink(to: string, subject: string, message: string): string {
  // "?", "&" and "#" are valid in the local part but would break the link: encode it, keep "@domain".
  const at = to.lastIndexOf('@');
  const address = `${encodeURIComponent(to.slice(0, at))}${to.slice(at)}`;
  const link = (body: string) =>
    `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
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
