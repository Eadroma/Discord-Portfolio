import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  BriefcaseBusiness,
  Code2,
  FolderGit2,
  Link2,
  Mail,
  MessageSquare,
  Phone,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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

// Header actions: links styled like Button, 44 px tall at every width (design F).
const linkButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-body font-semibold whitespace-nowrap outline-none transition-[background-color,transform] duration-(--dur-fast) ease-(--ease-out) focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:active:scale-100 [&_svg]:size-4 [&_svg]:shrink-0';
const secondaryButton = `${linkButton} bg-secondary text-secondary-foreground hover:bg-secondary/80`;

/** The status bubble under the name, also drawn by the admin preview. */
export const STATUS_BUBBLE_CLASS =
  'w-fit max-w-full rounded-[4px_14px_14px_14px] bg-secondary px-3.5 py-2.5 text-body font-medium break-words';

const reducedMotion = '(prefers-reduced-motion: reduce)';

/** Banner light following a mouse pointer. Writes the transform in a frame, never a render per move. */
const useBannerGlow = () => {
  const cardRef = useRef<HTMLElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  // Layout effect: the glow is in place before the first paint, no pop-in.
  useLayoutEffect(() => {
    const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduce = window.matchMedia(reducedMotion);
    const update = () => {
      setEnabled(mouse.matches && !reduce.matches);
    };
    update();
    mouse.addEventListener('change', update);
    reduce.addEventListener('change', update);
    return () => {
      mouse.removeEventListener('change', update);
      reduce.removeEventListener('change', update);
    };
  }, []);

  useEffect(() => {
    const card = cardRef.current;
    const glow = glowRef.current;
    const banner = glow?.parentElement;
    if (!enabled || !card || !glow || !banner) return;
    let frame = 0;
    let offset = 0;
    const onMove = (event: PointerEvent) => {
      const box = banner.getBoundingClientRect();
      // The glow rests at 70% of the banner (CSS left), so move it by the distance from there.
      offset = Math.min(Math.max(event.clientX - box.left, 0), box.width) - box.width * 0.7;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        glow.style.transform = `translateX(${String(offset)}px)`;
      });
    };
    card.addEventListener('pointermove', onMove);
    return () => {
      card.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [enabled]);

  return { cardRef, glowRef, enabled };
};

/**
 * Full-width profile header (design F): banner, avatar, name, "@handle · title · city", the actions and
 * the status bubble. Home puts the profile tabs right under it, so the card has no bottom edge of its own.
 */
const PersonalCard: React.FC = () => {
  const { t, i18n } = useTranslation();
  const glow = useBannerGlow();
  const language = i18n.resolvedLanguage;
  const { discord, github, linkedin } = user.socials;
  const handle = [
    discord && `@${discord}`,
    localize(user.jobTitle, language),
    localize(user.location, language),
  ]
    .filter(Boolean)
    .join(' \u00b7 ');
  const status = user.status ? localize(user.status, language).trim() : '';

  return (
    <header
      ref={glow.cardRef}
      className="overflow-hidden rounded-t-2xl border border-b-0 bg-card shadow-sm"
    >
      {/* Gradient from profile.json `theme`, like a Discord profile banner. Fixed height: no layout shift. */}
      <div
        aria-hidden="true"
        className="relative h-24 overflow-hidden bg-linear-to-br from-profile-primary to-profile-accent sm:h-40"
      >
        {glow.enabled && (
          <div
            ref={glow.glowRef}
            className="pointer-events-none absolute -top-36 left-[70%] -ml-80 h-80 w-160 rounded-full bg-radial-[closest-side] from-primary-foreground/25 to-transparent transition-transform duration-600 ease-(--ease-out) will-change-transform"
          />
        )}
      </div>
      <div className="flex flex-col gap-4 px-4 pb-4 sm:flex-row sm:flex-wrap sm:items-end sm:gap-x-6 sm:px-7">
        <img
          src="/icon.png"
          alt=""
          width={128}
          height={128}
          className="relative -mt-12 size-24 self-start shrink-0 rounded-full border-[7px] border-card bg-card object-cover sm:-mt-16 sm:size-32"
        />
        <div className="min-w-0 sm:flex-[999_1_20rem] sm:pt-3">
          <h1 className="text-[1.75rem] leading-tight font-extrabold sm:text-4xl">{user.name}</h1>
          <p className="mt-1.5 text-base text-muted-foreground">{handle}</p>
        </div>
        {/* Before the actions on phones, so the tabs follow the actions; under them from sm. */}
        {status && (
          <div className="sm:order-last sm:basis-full">
            <p className={STATUS_BUBBLE_CLASS}>
              <span className="sr-only">{t('profileHeader.statusLabel')} </span>
              {status}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2 sm:flex-auto sm:pb-1">
          <Link
            to="/contact"
            className={`${linkButton} flex-auto bg-primary text-primary-foreground hover:bg-primary-hover`}
          >
            <MessageSquare aria-hidden="true" />
            {t('profileHeader.message')}
          </Link>
          {github.trim() !== '' && (
            <a
              href={`https://github.com/${github}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('profileHeader.github')}
              className={secondaryButton}
            >
              <FolderGit2 aria-hidden="true" />
              {t('profileHeader.githubName')}
            </a>
          )}
          {linkedin.trim() !== '' && (
            <a
              href={linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('profileHeader.linkedin')}
              className={secondaryButton}
            >
              <Link2 aria-hidden="true" />
              {t('profileHeader.linkedinName')}
            </a>
          )}
        </div>
      </div>
    </header>
  );
};

/** Description, contact and skills, below the tabs until the About panel (#90) takes them. */
export const ProfileDetails: React.FC = () => {
  const { t, i18n } = useTranslation();

  return (
    <aside aria-label={t('profileHeader.details')} className="flex flex-col gap-3">
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <p className="text-body">{localize(user.description, i18n.resolvedLanguage)}</p>
        {/* Only a positive number: 0 or a null saved by the admin would read "0 years" or "null years". */}
        {typeof user.yearsOfExperience === 'number' && user.yearsOfExperience > 0 && (
          <Badge
            variant="secondary"
            className="w-fit max-w-full gap-2 rounded-full px-3 py-1 text-sm whitespace-normal [&>svg]:size-4"
          >
            <BriefcaseBusiness className="text-profile-accent" aria-hidden="true" />
            {t('personalCard.years', { count: user.yearsOfExperience })}
          </Badge>
        )}
        {/* On phones each link is a 44 px tall line, so the rows need no extra gap. */}
        <ul className="flex flex-col gap-2 text-body text-muted-foreground max-sm:gap-0">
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
        </ul>
      </section>
      <SkillsCard />
    </aside>
  );
};

export default PersonalCard;
