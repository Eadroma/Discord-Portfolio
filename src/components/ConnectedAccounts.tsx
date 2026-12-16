import React from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Copy, FolderGit2, Link2, Mail, Phone } from 'lucide-react';
import { profile } from '@/content/profile';
import { copyText } from '@/lib/clipboard';

const row =
  'flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-1.5 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring';

/** "Connected accounts" panel: profile links, plus email and phone copied in one click. */
const ConnectedAccounts: React.FC = () => {
  const { t } = useTranslation();
  const { socials } = profile;

  const links = [
    {
      icon: FolderGit2,
      label: socials.github,
      service: 'GitHub',
      href: `https://github.com/${socials.github}`,
    },
    { icon: Link2, label: profile.name, service: 'LinkedIn', href: socials.linkedin },
  ];

  const copies = [
    {
      icon: Mail,
      value: profile.email,
      label: t('accounts.email'),
      action: t('accounts.copyEmail', { value: profile.email }),
      done: t('accounts.emailCopied'),
    },
    {
      icon: Phone,
      value: profile.phone,
      label: t('accounts.phone'),
      action: t('accounts.copyPhone', { value: profile.phone }),
      done: t('accounts.phoneCopied'),
    },
  ];

  const copy = async (value: string, done: string) => {
    // Same id: a second click replaces the toast and restarts its timer instead of stacking.
    if (await copyText(value)) toast.success(done, { id: 'copy', duration: 2000 });
    // Long enough to select the value by hand.
    else
      toast.error(t('accounts.copyFailed'), { id: 'copy', description: value, duration: 10_000 });
  };

  return (
    <section aria-labelledby="connected-accounts" className="rounded-xl bg-card p-4">
      <h2
        id="connected-accounts"
        className="mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase"
      >
        {t('accounts.title')}
      </h2>
      <ul className="-mx-2 flex flex-col">
        {links.map(({ icon: Icon, label, service, href }) => (
          <li key={service}>
            <a href={href} target="_blank" rel="noopener noreferrer" className={row}>
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{label}</span>
                <span className="text-sm text-muted-foreground">
                  {service}
                  <span className="sr-only"> {t('accounts.newTab')}</span>
                </span>
              </span>
            </a>
          </li>
        ))}
        {copies.map(({ icon: Icon, value, label, action, done }) => (
          <li key={label}>
            <button
              type="button"
              aria-label={action}
              onClick={() => void copy(value, done)}
              className={row}
            >
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{label}</span>
                {/* break-all: a long address wraps at 360 px instead of overflowing. */}
                <span className="text-sm break-all text-muted-foreground">{value}</span>
              </span>
              <Copy className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default ConnectedAccounts;
