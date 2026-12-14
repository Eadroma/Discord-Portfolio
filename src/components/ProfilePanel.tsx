import React from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, FolderGit2, Link2, Mail, MapPin, Phone } from 'lucide-react';
import { localize, profile } from '@/content/profile';
import { formatMonthYear } from '@/lib/dates';

const ROLES_SHOWN = 12;

// The first job's start date; YYYY-MM-DD strings sort as dates.
const careerStart = profile.experiences.map((e) => e.startDate).sort()[0];

const heading = 'mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase';

/** The owner's profile, as Discord shows it in the right-hand panel of a DM. */
const ProfilePanel: React.FC = () => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const { socials } = profile;

  const connections = [
    {
      icon: FolderGit2,
      label: socials.github,
      service: 'GitHub',
      href: `https://github.com/${socials.github}`,
    },
    { icon: Link2, label: profile.name, service: 'LinkedIn', href: socials.linkedin },
    {
      icon: Mail,
      label: profile.email,
      service: t('contact.card.email'),
      href: `mailto:${profile.email}`,
    },
    {
      icon: Phone,
      label: profile.phone,
      service: t('contact.card.phone'),
      href: `tel:${profile.phone.replace(/\s/g, '')}`,
    },
  ];

  return (
    <aside aria-label={profile.name} className="flex flex-col bg-card">
      <div className="h-24 shrink-0 bg-linear-to-br from-profile-primary to-profile-accent" />

      <div className="flex flex-col px-4 pb-5">
        <div className="relative -mt-10 mb-3 w-fit">
          <img
            src="/icon.png"
            alt=""
            className="size-20 rounded-full border-[5px] border-card bg-card object-cover"
          />
          {/* Green only when a status says the owner is available, never a fake "online". */}
          {profile.status && (
            <span className="absolute right-0.5 bottom-0.5 size-5 rounded-full border-4 border-card bg-online" />
          )}
        </div>

        <h2 className="text-xl leading-tight font-extrabold">{profile.name}</h2>
        {socials.discord && <p className="text-body text-muted-foreground">{socials.discord}</p>}

        {profile.status && (
          <p className="mt-3 text-body">
            <span className="sr-only">{t('contact.card.status')} </span>
            {localize(profile.status, language)}
          </p>
        )}

        <hr className="my-4 border-border" />

        <section>
          <h3 className={heading}>{t('contact.card.about')}</h3>
          <p className="text-sm leading-relaxed">{localize(profile.description, language)}</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden="true" />
            {localize(profile.location, language)}
          </p>
        </section>

        {careerStart && (
          <section className="mt-4">
            <h3 className={heading}>{t('contact.card.since')}</h3>
            <p className="text-sm">
              {formatMonthYear(careerStart, language?.startsWith('fr') ? 'fr-FR' : 'en-US')}
            </p>
          </section>
        )}

        <section className="mt-4">
          <h3 className={heading}>{t('contact.card.roles')}</h3>
          <ul className="flex flex-wrap gap-1">
            {profile.skills.slice(0, ROLES_SHOWN).map((skill) => (
              <li
                key={skill.name}
                className="flex items-center gap-1.5 rounded border border-border px-1.5 py-0.5 text-xs font-medium"
              >
                {skill.icon && (
                  // Same tile as PersonalCard: most logos are dark.
                  <img
                    src={skill.icon}
                    alt=""
                    className="size-3.5 shrink-0 dark:rounded-[3px] dark:bg-white/90 dark:p-px"
                  />
                )}
                {skill.name}
              </li>
            ))}
            {profile.skills.length > ROLES_SHOWN && (
              <li className="px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">
                {t('contact.card.more', { count: profile.skills.length - ROLES_SHOWN })}
              </li>
            )}
          </ul>
        </section>

        <hr className="my-4 border-border" />

        <section>
          <h3 className={heading}>{t('contact.card.connections')}</h3>
          <ul className="-mx-2 flex flex-col">
            {connections.map(({ icon: Icon, label, service, href }) => {
              const external = href.startsWith('https:');
              return (
                <li key={service}>
                  <a
                    href={href}
                    {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="group flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">{label}</span>
                      <span className="text-xs text-muted-foreground">{service}</span>
                    </span>
                    {external && (
                      <ExternalLink
                        className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                        aria-hidden="true"
                      />
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </aside>
  );
};

export default ProfilePanel;
