import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AtSign, Briefcase, CheckCircle2, Hand, Rocket, SendHorizontal } from 'lucide-react';
import ProfilePanel from '@/components/ProfilePanel';
import { localize, profile } from '@/content/profile';
import { avatarUrl, DISCORD_TOKEN_KEY, readDiscordUser } from '@/lib/discord';
import { validateContact } from '@/lib/contact';
import type { DiscordUser } from '@/types/user';

interface SentMessage {
  id: number;
  name: string;
  text: string;
  replyTo: string;
  at: Date;
}

// Discord's composer fields: no border, a slightly lighter surface than the chat.
const input =
  'h-10 max-sm:min-h-11 w-full min-w-0 rounded-md bg-accent px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/60';

const QUICK_STARTS = [
  { key: 'job', icon: Briefcase },
  { key: 'mission', icon: Rocket },
  { key: 'hello', icon: Hand },
] as const;

const OwnerAvatar: React.FC<{ className: string }> = ({ className }) => (
  // icon.png is transparent: the fill gives it the round shape Discord avatars have.
  <img src="/icon.png" alt="" className={`rounded-full bg-muted object-cover ${className}`} />
);

const Contact: React.FC = () => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<SentMessage[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  // Fills the message with a quick start and puts the cursor at its end, ready to finish the sentence.
  const startWith = (text: string) => {
    setMessage(text);
    requestAnimationFrame(() => {
      const field = messageRef.current;
      field?.focus();
      field?.setSelectionRange(text.length, text.length);
    });
  };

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

  const send = async (form: HTMLFormElement) => {
    const input = { name, email, phone, message };
    const invalid = validateContact(input);
    if (invalid) {
      toast.error(t(`notification.contact.${invalid}`));
      return;
    }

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
        body: JSON.stringify({ ...input, website }),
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
        { id: Date.now(), name, text: message, replyTo: email || phone, at: new Date() },
      ]);
      setMessage('');
    } catch (error) {
      console.error('Failed to send message:', error);
      toast.error(t('notification.contact.error'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-4 lg:py-6">
      {/* The profile panel sets the card's height (at least 560px); the chat fills it and scrolls inside. */}
      <div className="grid overflow-hidden rounded-xl border bg-secondary shadow-sm lg:min-h-[560px] lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* The conversation: absolute on desktop so its messages never grow the card. */}
        <section aria-labelledby="dm-title" className="relative min-h-0">
          <div className="flex min-h-0 flex-col lg:absolute lg:inset-0">
            <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
              <AtSign className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <h1 id="dm-title" className="truncate text-base font-bold">
                {profile.name}
              </h1>
              {profile.status && (
                <span className="size-2.5 shrink-0 rounded-full bg-online" aria-hidden="true" />
              )}
              <span className="hidden truncate text-sm text-muted-foreground sm:inline">
                · {localize(profile.jobTitle, language)}
              </span>
            </header>

            <div className="flex min-h-0 flex-1 flex-col justify-end overflow-y-auto px-4 pt-8">
              <div className="flex flex-col gap-2 pb-4">
                <OwnerAvatar className="size-20" />
                <p className="text-3xl leading-tight font-extrabold">{profile.name}</p>
                {handle && <p className="text-lg text-muted-foreground">{handle}</p>}
                <p className="max-w-prose text-body text-muted-foreground">
                  {t('contact.dm.start', { name: profile.name.split(' ')[0] })}
                </p>
              </div>

              <div className="my-2 flex items-center gap-3" role="separator">
                <span className="h-px flex-1 bg-border" />
                <span className="text-sm font-semibold text-muted-foreground">
                  {t('contact.dm.today')}
                </span>
                <span className="h-px flex-1 bg-border" />
              </div>

              <ol className="flex flex-col gap-4 py-3">
                <li className="flex gap-4">
                  <OwnerAvatar className="mt-0.5 size-10 shrink-0" />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold">{profile.name}</span>
                      <span className="text-sm text-muted-foreground">{t('contact.dm.auto')}</span>
                    </p>
                    <p className="text-base">{t('contact.dm.greeting')}</p>
                    {/* Like a bot's buttons in Discord: each one starts the message for the visitor. */}
                    {sent.length === 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {QUICK_STARTS.map(({ key, icon: Icon }) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => startWith(t(`contact.dm.quick.${key}.text`))}
                            className="flex min-h-11 items-center gap-2 rounded-md bg-accent px-3 text-sm font-semibold outline-none transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Icon className="size-4" aria-hidden="true" />
                            {t(`contact.dm.quick.${key}.label`)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </li>

                {sent.map((m) => (
                  <li key={m.id} className="flex gap-4">
                    {user ? (
                      <img
                        src={avatarUrl(user, 80)}
                        alt=""
                        className="mt-0.5 size-10 shrink-0 rounded-full"
                      />
                    ) : (
                      <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground uppercase">
                        {m.name.trim().charAt(0)}
                      </span>
                    )}
                    <div className="flex min-w-0 flex-col gap-2">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-semibold">{m.name}</span>
                        <span className="text-sm text-muted-foreground">{time(m.at)}</span>
                      </p>
                      <p className="text-base break-words whitespace-pre-wrap">{m.text}</p>
                      {/* Discord-style embed: the receipt sits under the message it confirms. */}
                      <div
                        role="status"
                        className="max-w-md rounded border-l-4 border-online bg-card px-3 py-2"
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

            {/* The composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(e.currentTarget);
              }}
              className="shrink-0 px-4 pb-4"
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

              <div className="flex flex-col gap-2 rounded-lg bg-card p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {user ? (
                    <p className="flex h-10 min-w-0 items-center gap-2 px-1 text-sm text-muted-foreground">
                      <img src={avatarUrl(user, 48)} alt="" className="size-6 rounded-full" />
                      <span className="truncate">
                        {t('contact.sender.as')}{' '}
                        <span className="font-semibold text-foreground">{name}</span>
                      </span>
                    </p>
                  ) : (
                    <div>
                      <label htmlFor="contact-name" className="sr-only">
                        {t('contact.form.name.label')}
                      </label>
                      <input
                        id="contact-name"
                        name="name"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t('contact.form.name.label')}
                        className={input}
                        required
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="contact-email" className="sr-only">
                      {t('contact.form.email.label')}
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      name="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('contact.form.email.label')}
                      className={input}
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-phone" className="sr-only">
                      {t('contact.form.phone.label')}
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      name="phone"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t('contact.form.phone.label')}
                      className={input}
                    />
                  </div>
                </div>

                <div className="flex items-end gap-2 rounded-md bg-accent pr-1.5 focus-within:ring-2 focus-within:ring-ring/60">
                  <label htmlFor="contact-message" className="sr-only">
                    {t('contact.form.message.label')}
                  </label>
                  <textarea
                    ref={messageRef}
                    id="contact-message"
                    name="message"
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    // Enter sends, Shift+Enter starts a new line, as in Discord.
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                    placeholder={t('contact.dm.placeholder', { name: handle ?? profile.name })}
                    className="max-h-48 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground"
                    required
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label={t('contact.form.submit')}
                    className="mb-1 flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-accent active:scale-95 disabled:opacity-50"
                  >
                    {sending ? (
                      <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    ) : (
                      <SendHorizontal className="size-5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="px-1 text-sm text-muted-foreground">
                  {user || !import.meta.env.VITE_DISCORD_CLIENT_ID
                    ? t('contact.dm.hint')
                    : `${t('contact.dm.hint')} ${t('contact.sender.signIn')}`}
                </p>
              </div>
            </form>
          </div>
        </section>

        <div className="border-t lg:border-t-0 lg:border-l">
          <ProfilePanel />
        </div>
      </div>
    </div>
  );
};

export default Contact;
