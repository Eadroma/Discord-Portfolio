import {
  CONTACT_SUBJECTS,
  isContactSubject,
  validateContact,
  type ContactInput,
} from '../src/lib/contact.js';
import { allow, clientIp } from './_lib/rateLimit.js';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
// A newline in a one-line field would let a visitor fake an extra "**Email:**" line in the message.
// \s misses U+0085 (NEL), which Discord can render as a line break (#157).
const oneLine = (s: string) => s.replace(/[\s\u0085]+/g, ' ');
// Names and the email can hold Markdown characters: escape them so they can't add formatting.
// "." and "@" stay as they are, so the address can still be copied as is.
const escapeMarkdown = (s: string) => s.replace(/[\\*_~`|>[\]()#]/g, '\\$&');

/** 5 messages per 10 minutes and per IP: plenty for a person, a wall for a script. */
export const CONTACT_RATE = { limit: 5, windowSeconds: 600 };

/** Discord refuses webhook content longer than this. */
const DISCORD_CONTENT_MAX = 2000;

interface DiscordIdentity {
  id: string;
  username: string;
  globalName: string | null;
}

/**
 * The visitor's Discord account, proven by asking Discord who owns the token sent along.
 * Anything else (no token, expired, Discord down) means "not verified", never an error:
 * the message still goes through with the name typed in the form.
 */
async function verifiedIdentity(request: Request): Promise<DiscordIdentity | null> {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return null;
  try {
    const response = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: authorization },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const user = (await response.json()) as Partial<{
      id: string;
      username: string;
      global_name: string | null;
    }>;
    if (typeof user.id !== 'string' || typeof user.username !== 'string') return null;
    return { id: user.id, username: user.username, globalName: user.global_name ?? null };
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return Response.json({ error: 'notConfigured' }, { status: 500 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== 'object' || parsed === null) throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'invalidJson' }, { status: 400 });
  }

  // Honeypot: the "website" field is hidden from people, bots fill it in.
  if (str(body.website)) return new Response(null, { status: 204 });

  // No subject is fine; anything else must be one of the listed keys, never free text.
  const rawSubject = body.subject ?? '';
  if (rawSubject !== '' && !isContactSubject(rawSubject)) {
    return Response.json({ error: 'invalidSubject' }, { status: 400 });
  }
  const subject = isContactSubject(rawSubject) ? rawSubject : undefined;

  const input: ContactInput = {
    name: str(body.name),
    email: str(body.email),
    phone: str(body.phone),
    message: str(body.message),
    ...(subject && { subject }),
  };
  const error = validateContact(input);
  if (error) return Response.json({ error }, { status: 400 });

  // From the server's own labels: the visitor only picks a key.
  const subjectLine = input.subject ? `**Subject:** ${CONTACT_SUBJECTS[input.subject]}\n` : '';
  // trim after oneLine too: trim() keeps a U+0085 at either end, oneLine turns it into a space.
  const email = escapeMarkdown(oneLine(input.email.trim()).trim()) || '-';
  const phone = oneLine(input.phone.trim()) || '-';
  const contentFor = (identity: DiscordIdentity | null) => {
    // A verified sender's name comes from Discord, not from the form. Either may hold Markdown (* or _).
    const name = escapeMarkdown(
      oneLine(identity ? (identity.globalName ?? identity.username) : input.name),
    );
    // <@id> renders as a clickable member in Discord (to answer by DM); allowed_mentions stops the ping.
    const discordLine = identity
      ? `**Discord:** <@${identity.id}> (@${identity.username}, verified)`
      : '**Discord:** not signed in, name not verified';
    return `**Name:** ${name}\n${discordLine}\n**Email:** ${email}\n**Phone:** ${phone}\n${subjectLine}\n${input.message}`;
  };
  // Escaping can double a field: past Discord's 2000 the webhook would refuse it and the message
  // would be lost. Checked before allow(), so it costs no send, with the form's name.
  if (contentFor(null).length > DISCORD_CONTENT_MAX) {
    return Response.json({ error: 'tooLong' }, { status: 400 });
  }

  // Counted only here: a refused request posts nothing to Discord, so it costs no send (#33).
  // Before the identity lookup too, so a flood of valid requests can't hammer Discord's /users/@me.
  if (
    !(await allow(`contact:${clientIp(request)}`, CONTACT_RATE.limit, CONTACT_RATE.windowSeconds))
  ) {
    return Response.json(
      { error: 'tooManyRequests' },
      { status: 429, headers: { 'Retry-After': String(CONTACT_RATE.windowSeconds) } },
    );
  }

  // The Discord name and line can be longer than the typed ones: check again, still before the webhook.
  const content = contentFor(await verifiedIdentity(request));
  if (content.length > DISCORD_CONTENT_MAX) {
    return Response.json({ error: 'tooLong' }, { status: 400 });
  }

  // Shorter than the browser's 15 s, so a slow webhook can't post after the visitor saw a failure and retried.
  let response: Response;
  try {
    response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content,
        username: 'Portfolio contact',
        // Visitor text must never ping @everyone, roles or users.
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Timeout or network error: same answer as a webhook that refused the message.
    return Response.json({ error: 'upstream' }, { status: 502 });
  }

  if (!response.ok) return Response.json({ error: 'upstream' }, { status: 502 });
  return new Response(null, { status: 204 });
}
