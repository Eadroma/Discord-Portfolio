import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  CheckCheck,
  ChevronLeft,
  CircleAlert,
  LogOut,
  SendHorizontal,
  UserRound,
} from 'lucide-react';
import { SITE_HEADER_ID } from '@/components/Navbar';
import { profile } from '@/content/profile';
import {
  avatarUrl,
  discordSignIn,
  DISCORD_TOKEN_KEY,
  DISCORD_USER_KEY,
  readDiscordUser,
} from '@/lib/discord';
import { copyText } from '@/lib/clipboard';
import { CONTACT_LIMITS, mailtoLink, mailtoTruncates } from '@/lib/contact';
import type { ContactError, ContactInput } from '@/lib/contact';
import type { DiscordUser } from '@/types/user';
import {
  AUTO_REPLY_DELAY,
  clearContactDraft,
  exclusive,
  failedTwin,
  failureBox,
  formatCount,
  messageCounter,
  NEW_DRAFT,
  postContact,
  prepareContact,
  insertReply,
  revealDelta,
  revealView,
  saveContactDraft,
  SUBJECTS,
  takeContactDraft,
  TYPING_DELAY,
} from './contactForm';
import type { ContactField, FailureBox } from './contactForm';

type Delivery = 'sending' | 'sent' | 'failed';

type Entry =
  | {
      id: number;
      kind: 'visitor';
      name: string;
      at: Date;
      /** What was posted, so "Retry" sends exactly the same message. */
      body: ContactInput & { website: FormDataEntryValue | null };
      /** The text as typed, to clear the composer only if it still holds this message. */
      typed: string;
      /** The message under its subject line, as the bubble and the email fallback show it. */
      shown: string;
      status: Delivery;
      /** Failed because of the server, not the fields: the error box offers email and copy. */
      box?: FailureBox | null;
    }
  | { id: number; kind: 'auto'; name: string; email: string; phone: string };

// A new message (visitor or auto reply) rises 8px into place; reduced motion keeps a short fade.
const enter =
  'transition-[opacity,translate] duration-(--dur-slow) ease-(--ease-out) starting:opacity-0 motion-safe:starting:translate-y-(--dist-md) motion-reduce:duration-(--dur-fast)';

const label = 'text-sm font-semibold text-muted-foreground';
const field =
  'min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2.5 text-base transition-[border-color] duration-(--dur-fast) ease-linear placeholder:text-muted-foreground focus-visible:border-transparent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link aria-invalid:border-destructive dark:bg-popover';

const OwnerAvatar: React.FC<{ className: string }> = ({ className }) => (
  // icon.png is transparent: the fill gives it the round shape Discord avatars have.
  <img src="/icon.png" alt="" className={`rounded-full bg-muted object-cover ${className}`} />
);

// Mounted with the error, so @starting-style plays the entrance: fade, plus 4px down without reduced motion.
const FieldError: React.FC<{ id: string; text: string }> = ({ id, text }) => (
  <p
    id={id}
    className="text-sm text-destructive-text transition-[opacity,translate] duration-(--dur-fast) ease-(--ease-out) starting:opacity-0 motion-safe:starting:-translate-y-(--dist-sm)"
  >
    {text}
  </p>
);

// The short line's links: 20px of text, 44px of target.
const lineButton =
  '-my-3 min-h-11 rounded px-1 font-semibold text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring';

const boxButton =
  'flex min-h-11 items-center rounded-md px-4 font-semibold outline-none transition-[background-color] duration-(--dur-fast) ease-(--ease-out) focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-secondary';

const ERROR_BOX_ID = 'contact-error-box';

// Under a message the server did not take: email, copy and retry. `copied`: null before any copy.
const ErrorBox: React.FC<{
  mailto: string;
  box: FailureBox;
  long: boolean;
  copied: boolean | null;
  onCopy: () => void;
  onRetry: () => void;
  /** The box goes while it holds focus: focus must land somewhere, never on <body>. */
  onFocusLost: () => void;
}> = ({ mailto, box, long, copied, onCopy, onRetry, onFocusLost }) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const focusLost = useRef(onFocusLost);
  useLayoutEffect(() => {
    focusLost.current = onFocusLost;
  });
  // A layout cleanup runs while the box is still in the page, so it can tell where focus is.
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el?.contains(document.activeElement)) focusLost.current();
    };
  }, []);
  return (
    // Not an alert: every send that opens it moves focus here, which says its title and text.
    // The ring shows on that focus too, even after a click on Send (hence focus:, not focus-visible:).
    <div
      id={ERROR_BOX_ID}
      tabIndex={-1}
      role="group"
      aria-labelledby={`${ERROR_BOX_ID}-title`}
      aria-describedby={`${ERROR_BOX_ID}-text`}
      ref={ref}
      className="flex max-w-[560px] flex-col gap-2.5 outline-none focus:ring-2 focus:ring-ring rounded-lg border-t-3 border-destructive bg-secondary p-3.5 transition-[opacity,translate] duration-(--dur-fast) ease-(--ease-out) starting:opacity-0 motion-safe:starting:-translate-y-(--dist-sm)"
    >
      <p id={`${ERROR_BOX_ID}-title`} className="font-bold">
        {t('contact.fallback.title')}
      </p>
      <div id={`${ERROR_BOX_ID}-text`} className="flex flex-col gap-2.5">
        <p className="text-body">{t(box.text)}</p>
        {long && <p className="text-body">{t('contact.fallback.long')}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={mailto}
          className={`${boxButton} bg-primary font-bold text-primary-foreground hover:bg-primary-hover`}
        >
          {t('contact.fallback.button')}
        </a>
        <button type="button" onClick={onCopy} className={`${boxButton} bg-accent hover:bg-border`}>
          {copied ? t('contact.fallback.copied') : t('contact.fallback.copy')}
        </button>
        {box.retry && (
          <button type="button" onClick={onRetry} className={`${boxButton} hover:bg-accent`}>
            {t('contact.delivery.retry')}
          </button>
        )}
      </div>
      {/* The visible note is not announced: the page's copy region says each result once. */}
      <p aria-hidden="true" className="text-sm text-muted-foreground">
        {copied === true && t('contact.fallback.copiedNote')}
        {copied === false && t('contact.fallback.copyFailed')}
      </p>
    </div>
  );
};

/**
 * Where an element shows whole. Not scrollIntoView: it ignores the fixed navbar and the composer,
 * sticky on tall phones. Asked of the style, not a copy of the media query: only a sticky
 * composer covers the page.
 */
function revealBand(form: HTMLFormElement | null) {
  const navbar = document.getElementById(SITE_HEADER_ID)?.getBoundingClientRect().bottom ?? 0;
  const sticky = form && getComputedStyle(form).position === 'sticky';
  return revealView(navbar, sticky ? form.getBoundingClientRect().top : null, window.innerHeight);
}

function scrollPage(top: number) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollBy({ top, behavior: reduce ? 'auto' : 'smooth' });
}

// Same quiet look as the navbar's sign-in: the send button stays the only primary one.
const quietButton =
  'flex min-h-11 items-center justify-center gap-2 rounded-md px-3.5 font-semibold outline-none transition-[background-color] duration-(--dur-fast) ease-(--ease-out) focus-visible:ring-2 focus-visible:ring-ring';

const GUEST_ID = 'contact-visitor-guest';

/** Who is writing: the Discord account the server will check, or a visitor without one. */
const VisitorPanel: React.FC<{
  user: DiscordUser | null;
  owner: string;
  onSignIn: () => void;
  onSignOut: () => void;
}> = ({ user, owner, onSignIn, onSignOut }) => {
  const { t } = useTranslation();
  const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
  return (
    <aside
      aria-label={t('contact.visitor.label')}
      className="overflow-clip rounded-2xl border bg-card max-lg:mt-3 lg:rounded-l-none lg:border-l-0 lg:bg-background dark:border-transparent"
    >
      <div
        aria-hidden="true"
        className="h-20 bg-linear-to-br from-profile-primary to-profile-accent"
      />
      <div className="flex flex-col gap-3 px-4 pb-5">
        {user ? (
          <img
            src={avatarUrl(user, 160)}
            alt=""
            className="-mt-9 size-18 rounded-full border-6 border-card bg-muted lg:border-background"
          />
        ) : (
          <span className="-mt-9 flex size-18 items-center justify-center rounded-full border-6 border-card bg-accent text-muted-foreground lg:border-background">
            <UserRound aria-hidden="true" className="size-7" />
          </span>
        )}
        {user ? (
          <>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold">{user.globalName ?? user.username}</h2>
              {user.globalName && (
                <p className="truncate text-body text-muted-foreground">@{user.username}</p>
              )}
            </div>
            <p className="rounded-lg bg-secondary p-3 text-body">
              {t('contact.visitor.verified', { name: owner })}
            </p>
            <button
              type="button"
              onClick={onSignOut}
              className={`${quietButton} self-start px-3 text-destructive-text hover:bg-secondary`}
            >
              <LogOut aria-hidden="true" className="size-4" />
              {t('header.CTA.logout')}
            </button>
          </>
        ) : (
          <>
            {/* Takes focus after signing out here: the button that had it is gone. */}
            <h2
              id={GUEST_ID}
              tabIndex={-1}
              className="rounded text-lg font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('contact.visitor.guest')}
            </h2>
            {clientId && (
              <>
                <p className="text-body">{t('contact.visitor.signIn', { name: owner })}</p>
                <button
                  type="button"
                  onClick={() => {
                    onSignIn();
                    discordSignIn(clientId, import.meta.env.VITE_DISCORD_REDIRECT_URI, '/contact');
                  }}
                  className={`${quietButton} border hover:bg-secondary`}
                >
                  {t('header.CTA.login')}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

const Contact: React.FC = () => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [draft, setDraft] = useState(NEW_DRAFT);
  const { message, subject } = draft;
  const [error, setError] = useState<{ field: ContactField; code: ContactError } | null>(null);
  const [sending, setSending] = useState(false);
  const [thread, setThread] = useState<Entry[]>([]);
  // The message whose auto reply is on its way: the typing dots show only under it.
  const [typingFor, setTypingFor] = useState<number | null>(null);
  // The last copy from an error box: "Message copied" for 2 s, or the manual-copy hint.
  const [copied, setCopied] = useState<{ id: number; ok: boolean } | null>(null);
  // Where focus goes once the thread has rendered: a moved bubble, or its error box.
  const [focusTo, setFocusTo] = useState<{ id: number; box: boolean } | null>(null);
  const nextId = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  // Synchronous: a second Enter can land before React re-renders with `sending`.
  const busy = useRef(false);
  // Set once a draft is back from Discord: the first field to fill then takes focus, after that render.
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const stored = readDiscordUser();
    // Back from a Discord sign-in started here: the form as it was, once (the draft is removed).
    const saved = takeContactDraft();
    if (saved) {
      setEmail(saved.email);
      setPhone(saved.phone);
      setDraft({ message: saved.message, subject: saved.subject });
      // Signed in, the Discord name replaces the typed one.
      if (!stored) setName(saved.name);
      setRestored(true);
    }
    if (!stored) return;
    setUser(stored);
    setName(stored.globalName ?? stored.username);
  }, []);

  // Back from Discord, pick up at the first field still to fill, as rendered (signed in, the name
  // field is gone): the name, else an email when there is no phone either, else the message,
  // caret at the end. A plain visit takes no focus.
  useEffect(() => {
    if (!restored) return;
    const value = (id: string) =>
      document.querySelector<HTMLInputElement>(`#${id}`)?.value.trim() ?? null;
    if (value('contact-name') === '') {
      document.getElementById('contact-name')?.focus();
      return;
    }
    if (!value('contact-email') && !value('contact-phone')) {
      document.getElementById('contact-email')?.focus();
      return;
    }
    const el = messageRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [restored]);

  const signedOut = useRef(false);
  useEffect(() => {
    if (!user && signedOut.current) document.getElementById(GUEST_ID)?.focus();
    signedOut.current = false;
  }, [user]);

  // The same sign-out as the navbar's menu, without leaving the page: the draft stays.
  const signOut = () => {
    localStorage.removeItem(DISCORD_USER_KEY);
    sessionStorage.removeItem(DISCORD_TOKEN_KEY);
    signedOut.current = true;
    setUser(null);
    setName('');
    window.dispatchEvent(new Event('discord-auth-change'));
  };

  // Keep the newest message in view, like a chat. Scrolls only as far as needed: the end of the
  // thread just above the composer (pinned under sm when 700px tall), and the composer on screen.
  // When an error box opens under a failed message, it comes first: shown whole, buttons included,
  // even if a composer in the flow (short screens) then drops partly below the window.
  useEffect(() => {
    const end = endRef.current?.getBoundingClientRect();
    const form = formRef.current;
    if (!thread.length || !end || !form) return;
    const rect = form.getBoundingClientRect();
    const gap = Math.max(0, end.bottom - rect.top, rect.bottom - window.innerHeight);
    const box = document.getElementById(ERROR_BOX_ID);
    const top = box ? revealDelta(box.getBoundingClientRect(), revealBand(form), gap) : gap;
    if (top) scrollPage(top);
  }, [thread]);

  useEffect(() => {
    if (!focusTo) return;
    const target = document.getElementById(
      focusTo.box ? ERROR_BOX_ID : `contact-sent-${focusTo.id}`,
    );
    if (!target) return;
    target.focus({ preventScroll: true });
    // A box opens with a thread change in the same batch: the effect above already revealed it.
    if (focusTo.box) return;
    const top = revealDelta(target.getBoundingClientRect(), revealBand(formRef.current));
    if (top) scrollPage(top);
    // Set in the same batch as the thread change, so one run per request: later updates never steal focus.
  }, [focusTo]);

  // The typing dots and auto reply run on timers: leaving the page mid-way cancels them.
  const timers = useRef(new Set<number>());
  const alive = useRef(true);
  useEffect(() => {
    const pending = timers.current;
    alive.current = true;
    return () => {
      alive.current = false;
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);
  const later = (ms: number, run: () => void) => {
    if (!alive.current) return;
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      run();
    }, ms);
    timers.current.add(id);
  };

  const handle = profile.socials.discord;
  const ownerFirstName = profile.name.split(' ')[0];
  const time = (date: Date) =>
    date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });

  // The error goes away as soon as its field changes.
  const clear = (target: ContactField) => {
    if (error?.field === target) setError(null);
  };

  // Props that tie a field to its error message.
  const invalid = (target: ContactField) =>
    error?.field === target
      ? { 'aria-invalid': true, 'aria-describedby': `contact-${target}-error` }
      : {};

  const setStatus = (id: number, status: Delivery, box: FailureBox | null = null) =>
    setThread((list) =>
      list.map((e) => (e.id === id && e.kind === 'visitor' ? { ...e, status, box } : e)),
    );

  // Posts one thread entry; the caller holds the `busy` guard. Fields are never emptied on failure.
  // `fromThread`: sent again with a Retry button, whose place is gone; else from the composer.
  const deliver = async (entry: Extract<Entry, { kind: 'visitor' }>, fromThread = false) => {
    setStatus(entry.id, 'sending');
    setSending(true);
    // A new send is the next action on this message: its copy result goes.
    setCopied((c) => (c?.id === entry.id ? null : c));
    let boxed = false;
    try {
      // The server asks Discord who owns this token and signs the message with that account.
      const token = user ? sessionStorage.getItem(DISCORD_TOKEN_KEY) : null;
      const result = await postContact(entry.body, token);
      if (result !== 'sent') {
        // A refused message (400) gets no box: an email would be refused too. The box says the rest.
        const box = failureBox(result);
        boxed = box !== null;
        setStatus(entry.id, 'failed', box);
        return;
      }
      setStatus(entry.id, 'sent');
      clearContactDraft();
      // A retry can succeed after the visitor started a new message: keep that one.
      setDraft((d) => (d.message === entry.typed ? NEW_DRAFT : d));
      later(TYPING_DELAY, () => setTypingFor(entry.id));
      later(AUTO_REPLY_DELAY, () => {
        setTypingFor((id) => (id === entry.id ? null : id));
        setThread((list) =>
          insertReply<Entry>(list, entry.id, {
            id: nextId.current++,
            kind: 'auto',
            name: entry.name.trim().split(/\s+/)[0],
            email: entry.body.email,
            phone: entry.body.phone,
          }),
        );
      });
    } finally {
      setSending(false);
      if (fromThread || boxed) {
        // The bubble moved to the end: focus follows it. An error box that opens takes focus
        // wherever the send came from, so its buttons are next on Tab, even on a short screen.
        setFocusTo({ id: entry.id, box: boxed });
      } else {
        // Sent with the button: focus goes back to the message, ready for the next one.
        messageRef.current?.focus();
      }
    }
  };

  const send = (form: HTMLFormElement) =>
    exclusive(busy, async () => {
      const subjectLine = subject
        ? t('contact.conversation.subjectLine', {
            subject: t(`contact.conversation.subject.${subject}.subject`),
          })
        : '';
      const checked = prepareContact({
        name,
        email,
        phone,
        message,
        ...(subject && { subject }),
      });
      if ('error' in checked) {
        setError({ field: checked.field, code: checked.error });
        document.getElementById(`contact-${checked.field}`)?.focus();
        return;
      }
      setError(null);

      const fields = {
        name,
        body: { ...checked.input, website: new FormData(form).get('website') },
        typed: message,
        shown: subjectLine ? `${subjectLine}\n\n${message}` : message,
      };
      // Same text as a bubble that failed: resend that bubble instead of adding a duplicate.
      const twin = failedTwin(
        thread.filter((e) => e.kind === 'visitor'),
        checked.input,
      );
      if (twin) {
        const entry = { ...twin, ...fields };
        await deliver(moveToEnd(entry));
        return;
      }
      const entry = {
        id: nextId.current++,
        kind: 'visitor' as const,
        at: new Date(),
        status: 'sending' as const,
        ...fields,
      };
      setThread((list) => [...list, entry]);
      await deliver(entry);
    });

  // A message sent again goes to the end of the thread, like a new one: if it fails again it is
  // the last message, so the error box (always under the last one) is its own.
  const moveToEnd = (entry: Extract<Entry, { kind: 'visitor' }>) => {
    const moved = { ...entry, at: new Date() };
    setThread((list) => [...list.filter((e) => e.id !== entry.id), moved]);
    return moved;
  };

  const retry = (entry: Extract<Entry, { kind: 'visitor' }>) =>
    exclusive(busy, () => {
      // The Retry button goes with the bubble's old place: focus must not fall to <body>.
      setFocusTo({ id: entry.id, box: false });
      return deliver(moveToEnd(entry), true);
    });

  // Copies the whole message, subject line included, as the email would hold it.
  const copy = async (entry: Extract<Entry, { kind: 'visitor' }>) => {
    const ok = await copyText(entry.shown);
    const result = { id: entry.id, ok };
    setCopied(result);
    if (ok) {
      later(2000, () => setCopied((c) => (c === result ? null : c)));
    } else {
      // Select the bubble's text, so copying by hand is one shortcut away.
      const bubble = document.getElementById(`contact-sent-${entry.id}`);
      if (bubble) getSelection()?.selectAllChildren(bubble);
    }
  };

  // The error box belongs to the last message when the server failed it; older failures keep the short line.
  const last = thread.at(-1);
  const boxed = last?.kind === 'visitor' && last.status === 'failed' && last.box ? last : null;

  const counter = messageCounter(message.length);
  const describedBy =
    [
      error?.field === 'message' && 'contact-message-error',
      counter.show && 'contact-message-counter',
    ]
      .filter(Boolean)
      .join(' ') || undefined;

  const errorText = (target: ContactField) =>
    error?.field === target && (
      <FieldError
        id={`contact-${target}-error`}
        text={t(`contact.conversation.errors.${error.code}`)}
      />
    );

  // Phone: one column, the back link on its own line and the visitor's profile under the form.
  // From lg, three columns as in Discord. The page itself scrolls, never a column: see revealBand.
  return (
    <div className="mx-auto max-w-[760px] px-3 py-4 sm:px-4 lg:grid lg:max-w-[1440px] lg:grid-cols-[240px_minmax(0,1fr)_300px] lg:py-6">
      <nav
        aria-label={t('contact.dm.title')}
        className="mb-2 lg:mb-0 lg:flex lg:flex-col lg:gap-1 lg:rounded-l-2xl lg:border lg:border-r-0 lg:bg-background lg:px-2 lg:py-3 lg:dark:border-transparent"
      >
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-md px-2.5 font-semibold text-muted-foreground outline-none transition-[background-color,color] duration-(--dur-fast) ease-(--ease-out) hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          {t('contact.dm.back')}
        </Link>
        <p className="hidden px-2.5 pt-3.5 pb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase lg:block">
          {t('contact.dm.title')}
        </p>
        {/* The only conversation, open: no link. */}
        <p className="hidden min-h-11 items-center gap-2.5 rounded-md bg-accent px-2.5 font-semibold lg:flex">
          <OwnerAvatar className="size-8 shrink-0" />
          {ownerFirstName}
        </p>
      </nav>

      <section
        aria-labelledby="dm-title"
        className="grid min-h-[min(760px,calc(100dvh-104px))] grid-rows-[auto_minmax(0,1fr)_auto] overflow-clip rounded-2xl border bg-card lg:rounded-none dark:border-transparent"
      >
        <header className="flex min-h-13 flex-wrap items-center gap-x-2.5 gap-y-1 border-b px-4 py-2">
          <p className="font-bold">
            <span aria-hidden="true" className="text-muted-foreground">
              @{' '}
            </span>
            {ownerFirstName}
          </p>
          <p className="text-sm text-muted-foreground">{t('contact.dm.replies')}</p>
        </header>

        <div className="min-h-0 py-4">
          <div className="mx-4 mb-4 flex flex-col gap-1.5 border-b pb-4">
            <OwnerAvatar className="size-18" />
            <h1 id="dm-title" className="text-2xl font-extrabold">
              {profile.name}
            </h1>
            <p className="text-body text-muted-foreground">
              {t('contact.dm.start', { name: ownerFirstName })}
            </p>
          </div>
          {/* The live log holds the bubbles only: the error box below must not be read as an addition. */}
          <div role="log" aria-live="polite" aria-relevant="additions">
            <div className="mx-4 mb-3 flex items-center gap-3" role="separator">
              <span className="h-px flex-1 bg-border" />
              <span className="text-sm font-semibold text-muted-foreground">
                {t('contact.dm.today')}
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <ol className="flex flex-col gap-3">
              <li className="flex gap-3 px-4 py-1.5">
                <OwnerAvatar className="size-10 shrink-0" />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-1.5">
                    <span className="font-bold">{profile.name}</span>
                    <span className="rounded bg-secondary px-1.5 text-xs font-bold text-muted-foreground">
                      {t('contact.conversation.auto')}
                    </span>
                  </p>
                  <p className="text-body">{t('contact.conversation.greeting')}</p>
                  <div
                    role="group"
                    aria-label={t('contact.conversation.subjects')}
                    className="mt-2.5 flex flex-wrap gap-2"
                  >
                    {SUBJECTS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={subject === key}
                        onClick={() => {
                          setDraft({ message, subject: subject === key ? null : key });
                          messageRef.current?.focus();
                        }}
                        className="min-h-11 rounded-full border border-transparent bg-secondary px-3.5 font-semibold outline-none transition-[background-color,scale] duration-(--dur-fast) ease-(--ease-out) hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:duration-(--dur-press) motion-safe:active:scale-96 aria-pressed:border-primary aria-pressed:bg-primary/18"
                      >
                        {t(`contact.conversation.subject.${key}.label`)}
                      </button>
                    ))}
                  </div>
                </div>
              </li>

              {thread.map((m) =>
                m.kind === 'auto' ? (
                  <li key={m.id} className={`flex gap-3 px-4 py-1.5 ${enter}`}>
                    <OwnerAvatar className="size-10 shrink-0" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-1.5">
                        <span className="font-bold">{profile.name}</span>
                        <span className="rounded bg-secondary px-1.5 text-xs font-bold text-muted-foreground">
                          {t('contact.conversation.auto')}
                        </span>
                      </p>
                      {/* Fixed text: it confirms delivery, never that the message was read. */}
                      <p className="text-body break-words">
                        {m.email
                          ? t('contact.delivery.autoReply', { name: m.name, email: m.email })
                          : t('contact.delivery.autoReplyPhone', { name: m.name, phone: m.phone })}
                      </p>
                    </div>
                  </li>
                ) : (
                  <li key={m.id} className={`flex gap-3 px-4 py-1.5 ${enter}`}>
                    {user ? (
                      <img
                        src={avatarUrl(user, 80)}
                        alt=""
                        className="size-10 shrink-0 rounded-full"
                      />
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground uppercase">
                        {m.name.trim().charAt(0)}
                      </span>
                    )}
                    <div className="flex min-w-0 flex-col">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-bold">{m.name}</span>
                        <span className="text-sm text-muted-foreground">{time(m.at)}</span>
                      </p>
                      <p
                        id={`contact-sent-${m.id}`}
                        tabIndex={-1}
                        className="rounded text-body break-words whitespace-pre-wrap outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {m.shown}
                      </p>
                      {m === boxed ? null : (
                        /* One fixed 20px line whatever the state, so nothing below moves. The buttons sit
                           outside role="status": a label change must not be announced a second time. */
                        <>
                          <div className="mt-1 flex h-5 items-center gap-1.5 text-sm">
                            <p role="status" className="flex items-center gap-1.5">
                              {m.status === 'sending' && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent text-muted-foreground [animation-duration:700ms] motion-reduce:animate-none motion-reduce:border-r-current motion-reduce:opacity-60"
                                  />
                                  <span className="text-muted-foreground">
                                    {t('contact.delivery.sending')}
                                  </span>
                                </>
                              )}
                              {m.status === 'sent' && (
                                <span className="flex items-center gap-1.5 text-online-text">
                                  <CheckCheck
                                    aria-hidden="true"
                                    className="size-4 transition-[opacity,scale] duration-(--dur-base) ease-(--ease-out) starting:opacity-0 motion-safe:starting:scale-50"
                                  />
                                  {t('contact.delivery.sent', { name: ownerFirstName })}
                                </span>
                              )}
                              {m.status === 'failed' && (
                                <span className="flex items-center gap-1.5 text-destructive-text">
                                  <CircleAlert aria-hidden="true" className="size-4" />
                                  {t('contact.delivery.failed')}
                                </span>
                              )}
                            </p>
                            {m.status === 'failed' && (
                              <>
                                <span aria-hidden="true" className="text-muted-foreground">
                                  ·
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void retry(m)}
                                  className={lineButton}
                                >
                                  {t('contact.delivery.retry')}
                                </button>
                                <span aria-hidden="true" className="text-muted-foreground">
                                  ·
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void copy(m)}
                                  className={lineButton}
                                >
                                  {copied?.id === m.id && copied.ok
                                    ? t('contact.fallback.copied')
                                    : t('contact.delivery.copy')}
                                </button>
                              </>
                            )}
                          </div>
                          {/* Until the next action on this message. The copy region already says it. */}
                          {m.status === 'failed' && copied?.id === m.id && !copied.ok && (
                            <p aria-hidden="true" className="mt-1 text-sm text-destructive-text">
                              {t('contact.fallback.copyFailed')}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                ),
              )}
            </ol>
          </div>
          {boxed?.box && (
            // Out of the log, right under the failed bubble (always the last entry), in its text column.
            <div className="mt-0.5 pr-4 pl-17">
              <ErrorBox
                box={boxed.box}
                mailto={mailtoLink(
                  profile.email,
                  t('contact.fallback.subject', { name: boxed.name.trim() }),
                  boxed.shown,
                )}
                long={mailtoTruncates(
                  profile.email,
                  t('contact.fallback.subject', { name: boxed.name.trim() }),
                  boxed.shown,
                )}
                copied={copied?.id === boxed.id ? copied.ok : null}
                onCopy={() => void copy(boxed)}
                onRetry={() => void retry(boxed)}
                onFocusLost={() => {
                  setFocusTo({ id: boxed.id, box: false });
                }}
              />
            </div>
          )}
          {/* One polite region for every copy, from the box or a short line: each result is said once. */}
          <p id="contact-copy-status" aria-live="polite" className="sr-only">
            {copied?.ok === true && t('contact.fallback.copied')}
            {copied?.ok === false && t('contact.fallback.copyFailed')}
          </p>
          {/* Reserved 28px line, so the dots never push the thread. Decorative: the reply itself is announced. */}
          {/* Only under the message they answer: never under a newer one being sent or failed,
              since the reply they announce lands above it. */}
          <div ref={endRef} aria-hidden="true" className="h-7 px-4">
            {last?.id === typingFor && (
              <p className="flex h-full items-center gap-2 text-sm text-muted-foreground transition-[opacity,translate] duration-(--dur-fast) ease-(--ease-out) starting:opacity-0 motion-safe:starting:translate-y-(--dist-sm)">
                <span className="flex gap-1">
                  {['', '[animation-delay:150ms]', '[animation-delay:300ms]'].map((delay) => (
                    <span
                      key={delay}
                      className={`size-1.5 animate-typing rounded-full bg-current opacity-70 motion-reduce:animate-none ${delay}`}
                    />
                  ))}
                </span>
                {t('contact.delivery.typing')}
              </p>
            )}
          </div>
        </div>

        {/* Pinned to the bottom under sm, so a new message never pushes it down (CLS 0); only from
            700px tall: on a shorter screen it would cover the error box, so it stays in the flow. */}
        <form
          ref={formRef}
          noValidate
          aria-busy={sending || undefined}
          onSubmit={(e) => {
            e.preventDefault();
            void send(e.currentTarget);
          }}
          className="grid gap-2.5 border-t bg-card px-4 pt-3 pb-4 max-sm:bottom-0 max-sm:[@media(min-height:700px)]:sticky"
        >
          {/* Honeypot: hidden from people and screen readers, bots fill it in */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />

          {/* Signed in, the name is the Discord account's, shown in the visitor panel. */}
          {!user && (
            <div className="grid content-start gap-1">
              <label htmlFor="contact-name" className={label}>
                {t('contact.conversation.name')}
              </label>
              <input
                id="contact-name"
                name="name"
                autoComplete="name"
                value={name}
                maxLength={CONTACT_LIMITS.name}
                onChange={(e) => {
                  setName(e.target.value);
                  clear('name');
                }}
                className={field}
                {...invalid('name')}
              />
              {errorText('name')}
            </div>
          )}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="grid content-start gap-1">
              <label htmlFor="contact-email" className={label}>
                {t('contact.conversation.email')}
              </label>
              <input
                id="contact-email"
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                maxLength={CONTACT_LIMITS.email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clear('email');
                }}
                className={field}
                {...invalid('email')}
              />
              {errorText('email')}
            </div>
            <div className="grid content-start gap-1">
              <label htmlFor="contact-phone" className={label}>
                {t('contact.conversation.phone')}
              </label>
              <input
                id="contact-phone"
                type="tel"
                name="phone"
                autoComplete="tel"
                value={phone}
                maxLength={CONTACT_LIMITS.phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clear('phone');
                  // Either one answers "missing contact": a phone clears that email error too.
                  if (error?.code === 'missingContact') setError(null);
                }}
                className={field}
                {...invalid('phone')}
              />
              {errorText('phone')}
            </div>
          </div>

          <div className="grid gap-1">
            <label htmlFor="contact-message" className="sr-only">
              {t('contact.form.message.label')}
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <textarea
                ref={messageRef}
                id="contact-message"
                name="message"
                rows={1}
                value={message}
                maxLength={CONTACT_LIMITS.message}
                onChange={(e) => {
                  setDraft({ message: e.target.value, subject });
                  clear('message');
                }}
                // Enter sends, Shift+Enter starts a new line, as in Discord.
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder={t('contact.dm.placeholder', { name: handle ?? profile.name })}
                className={`${field} field-sizing-content max-h-40 resize-none`}
                aria-invalid={error?.field === 'message' || undefined}
                aria-describedby={describedBy}
              />
              <button
                type="submit"
                // Not `disabled`: the button keeps its focus. A click while sending does nothing (`busy`).
                aria-disabled={sending || undefined}
                aria-label={t(sending ? 'contact.delivery.sending' : 'contact.form.submit')}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground outline-none transition-[background-color,scale] duration-(--dur-fast) ease-(--ease-out) hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:duration-(--dur-press) motion-safe:active:scale-95 aria-disabled:opacity-50 aria-disabled:hover:bg-primary aria-disabled:active:scale-100"
              >
                {/* The receipt under the message shows the progress. */}
                <SendHorizontal className="size-5" aria-hidden="true" />
              </button>
            </div>
            {errorText('message')}
          </div>
          <div className="flex items-start justify-between gap-3 text-sm text-muted-foreground">
            <p className="min-w-0">{t('contact.conversation.required')}</p>
            {counter.show && (
              <p id="contact-message-counter" className="shrink-0 tabular-nums">
                {t('contact.dm.counter', {
                  n: formatCount(message.length, language),
                  max: formatCount(CONTACT_LIMITS.message, language),
                })}
              </p>
            )}
          </div>
          {/* Announced once, when maxLength starts refusing characters. */}
          <p aria-live="polite" className="sr-only">
            {counter.full &&
              t('contact.dm.limitReached', {
                max: formatCount(CONTACT_LIMITS.message, language),
              })}
          </p>
        </form>
      </section>

      <VisitorPanel
        user={user}
        owner={ownerFirstName}
        onSignIn={() => saveContactDraft({ name, email, phone, message, subject })}
        onSignOut={signOut}
      />
    </div>
  );
};

export default Contact;
