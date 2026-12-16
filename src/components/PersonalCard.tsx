import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Code2, Link2, Mail, MapPin, Phone, Send } from 'lucide-react';
import { localize, profile as user } from '@/content/profile';
import { languageColor } from '@/lib/languageColors';
import { firstHiddenIndex } from '@/lib/lines';

const sectionTitle =
  'mb-3 flex items-center gap-2 text-xs font-bold tracking-wider text-muted-foreground uppercase';

// On phones the skills fold to this many lines behind a "+N" button.
const SKILL_LINES = 2;

const SkillsCard: React.FC = () => {
  const { t } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [hidden, setHidden] = useState(0);
  // Top of the first folded skill, relative to the list: the folded list's height.
  const [cutoff, setCutoff] = useState(0);

  // Wrapping depends on the width and the font, so measure again on resize and once Figtree has loaded
  // (a folded list keeps its height when the font swaps, so the observer alone would miss it).
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let mounted = true;
    const measure = () => {
      if (!mounted) return;
      const items = [...list.children] as HTMLElement[];
      const index = firstHiddenIndex(
        items.map((item) => item.offsetTop),
        SKILL_LINES,
      );
      setHidden(items.length - index);
      setCutoff(items[index]?.offsetTop ?? 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    void document.fonts.ready.then(measure);
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, []);

  const folded = !expanded && hidden > 0;

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm">
      <h2 className={sectionTitle}>
        <Code2 className="size-4 text-primary" aria-hidden="true" />
        {t('bio.skills')}
      </h2>
      <ul
        id="skills-list"
        ref={listRef}
        style={{ '--skills-cutoff': `${cutoff}px` } as React.CSSProperties}
        className={`relative flex flex-wrap gap-1.5 ${folded ? 'max-sm:max-h-(--skills-cutoff) max-sm:overflow-hidden' : ''}`}
      >
        {user.skills.map((skill) => (
          <li
            key={skill.name}
            className="flex items-center gap-1.5 rounded-md bg-secondary px-2 py-1 text-sm font-medium"
          >
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: languageColor(skill.name) }}
              aria-hidden="true"
            />
            {skill.name}
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="skills-list"
          onClick={() => setExpanded((open) => !open)}
          className="mt-2 min-h-11 rounded-md bg-secondary px-3 text-sm font-semibold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
        >
          {expanded ? (
            t('bio.showLess')
          ) : (
            <>
              {t('contact.card.more', { count: hidden })}
              <span className="sr-only"> {t('bio.skills')}</span>
            </>
          )}
        </button>
      )}
    </section>
  );
};

const ContactCard: React.FC = () => {
  const { t } = useTranslation();

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm">
      <h2 className={sectionTitle}>
        <Send className="size-4 text-primary" aria-hidden="true" />
        {t('header.navigation.contact')}
      </h2>
      <Link
        to="/contact"
        className="flex items-center justify-center max-sm:min-h-11 rounded-md bg-primary px-4 py-2.5 text-center text-body font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        {t('contact.title')}
      </Link>
    </section>
  );
};

const PersonalCard: React.FC = () => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;

  return (
    <div className="flex w-full flex-col gap-3 lg:w-[40%]">
      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {/* Gradient from profile.json `theme`, like a Discord profile banner. */}
        <div className="h-24 bg-linear-to-br from-profile-primary to-profile-accent" />
        <div className="flex flex-col gap-4 px-4 pb-5 sm:px-5">
          <div className="relative -mt-10 w-fit">
            <img
              src="/icon.png"
              alt=""
              className="size-20 rounded-full border-[5px] border-card bg-card object-cover"
            />
            <span className="absolute right-0.5 bottom-0.5 size-5 rounded-full border-4 border-card bg-online" />
          </div>

          <div>
            <h1 className="text-2xl leading-tight font-extrabold">{user.name}</h1>
            <p className="text-body text-muted-foreground">{localize(user.jobTitle, language)}</p>
            {user.status && (
              <p className="mt-2 flex items-center gap-2 rounded-md bg-secondary px-2.5 py-1.5 text-sm font-medium">
                <span className="size-2 shrink-0 rounded-full bg-online" aria-hidden="true" />
                {localize(user.status, language)}
              </p>
            )}
          </div>

          {/* On phones each link is a 44 px tall line, so the rows need no extra gap. */}
          <ul className="flex flex-col gap-2 text-body text-muted-foreground max-sm:gap-0">
            <li className="flex items-center gap-2">
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              {localize(user.location, language)}
            </li>
            <li className="flex items-center gap-2">
              <Phone className="size-4 shrink-0" aria-hidden="true" />
              <a
                href={`tel:${user.phone.replace(/\s/g, '')}`}
                className="transition-colors hover:text-foreground max-sm:leading-11"
              >
                {user.phone}
              </a>
            </li>
            <li className="flex min-w-0 items-center gap-2">
              <Mail className="size-4 shrink-0" aria-hidden="true" />
              <a
                href={`mailto:${user.email}`}
                className="truncate transition-colors hover:text-foreground max-sm:leading-11"
              >
                {user.email}
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Link2 className="size-4 shrink-0" aria-hidden="true" />
              <a
                href={user.socials.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-foreground max-sm:leading-11"
              >
                {t('bio.linkedin')}
              </a>
            </li>
          </ul>

          <div className="h-px bg-border" />
          <p className="text-body">{localize(user.description, language)}</p>
        </div>
      </section>

      <SkillsCard />
      <ContactCard />
    </div>
  );
};

export default PersonalCard;
