import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CheckCircle2, SendHorizontal } from 'lucide-react';
import { profile } from '@/content/profile';
import { avatarUrl, DISCORD_TOKEN_KEY, readDiscordUser } from '@/lib/discord';
import type { ContactError } from '@/lib/contact';
import type { DiscordUser } from '@/types/user';
import { exclusive, NEW_DRAFT, prepareContact, SUBJECTS } from './contactForm';
import type { ContactField } from './contactForm';

interface SentMessage {
  id: number;
  name: string;
  text: string;
  replyTo: string;
  at: Date;
}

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

const Contact: React.FC = () => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [draft, setDraft] = useState(NEW_DRAFT);
  const { message, subject } = draft;
  const [error, setError] = useState<{ field: ContactField; code: ContactError } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<SentMessage[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  // Synchronous: a second Enter can land before React re-renders with `sending`.
  const busy = useRef(false);

  useEffect(() => {
    const stored = readDiscordUser();
    if (!stored) return;
    setUser(stored);
    setName(stored.globalName ?? stored.username);
  }, []);

  // Keep the newest message in view, like a chat.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [sent.length]);

  const handle = profile.socials.discord;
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

  const send = (form: HTMLFormElement) =>
    exclusive(busy, async () => {
      const subjectLine = subject
        ? t('contact.conversation.subjectLine', {
            subject: t(`contact.conversation.subject.${subject}.subject`),
          })
        : '';
      // The phone field is gone; the server still takes the key, empty.
      const checked = prepareContact({ name, email, phone: '', message }, subjectLine);
      if ('error' in checked) {
        setError({ field: checked.field, code: checked.error });
        document.getElementById(`contact-${checked.field}`)?.focus();
        return;
      }
      setError(null);

      setSending(true);
      try {
        const website = new FormData(form).get('website');
        // The server asks Discord who owns this token and signs the message with that account.
        const token = user ? sessionStorage.getItem(DISCORD_TOKEN_KEY) : null;
        const response = await fetch('/api/contact', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: token } : {}),
          },
          body: JSON.stringify({ ...checked.input, website }),
        });
        if (!response.ok) {
          toast.error(
            t(
              response.status === 429
                ? 'notification.contact.tooManyRequests'
                : 'notification.contact.error',
            ),
          );
          return;
        }
        setSent((list) => [
          ...list,
          { id: Date.now(), name, text: checked.input.message, replyTo: email, at: new Date() },
        ]);
        setDraft(NEW_DRAFT);
      } catch (error) {
        console.error('Failed to send message:', error);
        toast.error(t('notification.contact.error'));
      } finally {
        setSending(false);
        // The disabled send button dropped focus to <body>: give it back to the message.
        messageRef.current?.focus();
      }
    });

  const errorText = (target: ContactField) =>
    error?.field === target && (
      <FieldError
        id={`contact-${target}-error`}
        text={t(`contact.conversation.errors.${error.code}`)}
      />
    );

  return (
    <div className="mx-auto max-w-[760px] px-3 py-4 sm:px-4 lg:py-6">
      <section
        aria-labelledby="dm-title"
        className="grid min-h-[min(760px,calc(100dvh-104px))] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-2xl border bg-card dark:border-transparent"
      >
        <header className="flex items-center gap-3 border-b px-4 py-3">
          <OwnerAvatar className="size-10 shrink-0" />
          <div className="min-w-0">
            <h1 id="dm-title" className="text-lg leading-tight font-bold">
              {profile.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              {/* No presence dot nor "Online" until real Discord presence (Lanyard, #19) is wired. */}
              {t('contact.conversation.reach')}
            </p>
          </div>
        </header>

        <div role="log" aria-live="polite" aria-relevant="additions" className="min-h-0 py-4">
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

            {sent.map((m) => (
              <li key={m.id} className="flex gap-3 px-4 py-1.5">
                {user ? (
                  <img src={avatarUrl(user, 80)} alt="" className="size-10 shrink-0 rounded-full" />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground uppercase">
                    {m.name.trim().charAt(0)}
                  </span>
                )}
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-bold">{m.name}</span>
                    <span className="text-sm text-muted-foreground">{time(m.at)}</span>
                  </p>
                  <p className="text-body break-words whitespace-pre-wrap">{m.text}</p>
                  {/* Discord-style embed: the receipt sits under the message it confirms. */}
                  <div
                    role="status"
                    className="max-w-md rounded border-l-4 border-online bg-secondary px-3 py-2"
                  >
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <CheckCircle2 className="size-4 text-online" aria-hidden="true" />
                      {t('contact.dm.sentTitle')}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {t('contact.dm.sentReply', { contact: m.replyTo })}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <div ref={endRef} />
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void send(e.currentTarget);
          }}
          className="grid gap-2.5 border-t px-4 pt-3 pb-4"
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

          <div className="grid gap-2.5 sm:grid-cols-2">
            {user ? (
              <div className="grid content-start gap-1">
                <p className={label}>{t('contact.sender.as')}</p>
                <p className="flex min-h-11 min-w-0 items-center gap-2">
                  <img src={avatarUrl(user, 48)} alt="" className="size-6 rounded-full" />
                  <span className="truncate font-semibold">{name}</span>
                </p>
              </div>
            ) : (
              <div className="grid content-start gap-1">
                <label htmlFor="contact-name" className={label}>
                  {t('contact.conversation.name')}
                </label>
                <input
                  id="contact-name"
                  name="name"
                  autoComplete="name"
                  value={name}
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
                onChange={(e) => {
                  setEmail(e.target.value);
                  clear('email');
                }}
                className={field}
                {...invalid('email')}
              />
              {errorText('email')}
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
                {...invalid('message')}
              />
              <button
                type="submit"
                disabled={sending}
                aria-label={t('contact.form.submit')}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground outline-none transition-[background-color,scale] duration-(--dur-fast) ease-(--ease-out) hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:duration-(--dur-press) motion-safe:active:scale-95 disabled:opacity-50"
              >
                {sending ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                ) : (
                  <SendHorizontal className="size-5" aria-hidden="true" />
                )}
              </button>
            </div>
            {errorText('message')}
          </div>
          <p className="text-sm text-muted-foreground">
            {user || !import.meta.env.VITE_DISCORD_CLIENT_ID
              ? t('contact.dm.hint')
              : `${t('contact.dm.hint')} ${t('contact.sender.signIn')}`}
          </p>
        </form>
      </section>
    </div>
  );
};

export default Contact;
