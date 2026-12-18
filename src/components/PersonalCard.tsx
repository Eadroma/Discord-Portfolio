import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  BriefcaseBusiness,
  Code2,
  Download,
  FolderGit2,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
} from 'lucide-react';
import Slot from '@/components/Slot';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

// Link styled like Button (it only renders <button>); 44 px tall on phones like Button.
const linkButton =
  'inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap outline-none transition-[background-color,transform] duration-(--dur-fast) ease-(--ease-out) focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:active:scale-100 max-sm:min-h-11 [&_svg]:size-4 [&_svg]:shrink-0';

const badge = 'max-w-full gap-2 rounded-full px-3 py-1 text-sm whitespace-normal [&>svg]:size-4';

const presenceStyle = {
  online: { dot: 'bg-online', text: 'text-online-text' },
  idle: { dot: 'bg-idle', text: 'text-idle-text' },
} as const;

interface PersonalCardProps {
  /** Real Discord presence (Lanyard, #19). Without it, no dot and no "Online": never a fake presence. */
  presence?: keyof typeof presenceStyle;
}

const reducedMotion = '(prefers-reduced-motion: reduce)';

/** "Online" ring: 3 pings after 600 ms, then stops. Reduced motion: one fade, no scale. */
const useOnlineRing = (online: boolean) => {
  const ringRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const ring = ringRef.current;
    if (!online || !ring) return;
    const still = window.matchMedia(reducedMotion).matches;
    const easing = getComputedStyle(ring).getPropertyValue('--ease-out').trim() || 'ease-out';
    const animation = ring.animate(
      still
        ? { opacity: [0.6, 0] }
        : { transform: ['scale(0.8)', 'scale(1.6)'], opacity: [0.6, 0] },
      { duration: 2400, delay: 600, iterations: still ? 1 : 3, easing },
    );
    return () => {
      animation.cancel();
    };
  }, [online]);
  return ringRef;
};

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

const PersonalCard: React.FC<PersonalCardProps> = ({ presence }) => {
  const { t, i18n } = useTranslation();
  const ringRef = useOnlineRing(presence === 'online');
  const glow = useBannerGlow();
  const language = i18n.resolvedLanguage;
  const { discord } = user.socials;
  const location = localize(user.location, language);
  const handle = [discord && `@${discord}`, localize(user.jobTitle, language), location]
    .filter(Boolean)
    .join(' \u00b7 ');

  return (
    <div className="flex w-full flex-col gap-3 lg:w-[40%]">
      <section ref={glow.cardRef} className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {/* Gradient from profile.json `theme`, like a Discord profile banner. Fixed height: no layout shift. */}
        <div
          aria-hidden="true"
          className="relative h-24 overflow-hidden bg-linear-to-br from-profile-primary to-profile-accent sm:h-28"
        >
          {glow.enabled && (
            <div
              ref={glow.glowRef}
              className="pointer-events-none absolute -top-36 left-[70%] -ml-80 h-80 w-160 rounded-full bg-radial-[closest-side] from-primary-foreground/25 to-transparent transition-transform duration-600 ease-(--ease-out) will-change-transform"
            />
          )}
        </div>
        <div className="flex flex-col gap-4 px-4 pb-5 sm:px-5">
          <div className="relative -mt-10 w-fit">
            <img
              src="/icon.png"
              alt=""
              width={80}
              height={80}
              className="size-20 rounded-full border-[5px] border-card bg-card object-cover"
            />
            {presence && (
              <span
                className={`absolute right-0.5 bottom-0.5 size-5 rounded-full border-4 border-card ${presenceStyle[presence].dot}`}
              >
                {/* Only for a real "online" status: never a fake presence. Hidden at rest; the animation shows it. */}
                {presence === 'online' && (
                  <span
                    ref={ringRef}
                    data-ring=""
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 rounded-full border-2 border-online opacity-0"
                  />
                )}
              </span>
            )}
          </div>

          <div>
            <h1 className="text-2xl leading-tight font-extrabold">{user.name}</h1>
            <p className="mt-1 text-body text-muted-foreground">
              <Slot label={t('profileHeader.handleSlot')} value={discord} />
              {!discord && ' '}
              {handle}
            </p>
            {presence && (
              <p className="mt-3 inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl bg-secondary px-3 py-2 text-sm">
                <span
                  className={`size-2 shrink-0 rounded-full ${presenceStyle[presence].dot}`}
                  aria-hidden="true"
                />
                <b className={`font-bold whitespace-nowrap ${presenceStyle[presence].text}`}>
                  {t(`profileHeader.${presence}`)}
                </b>
                <Slot label={t('profileHeader.statusSlot')} value={user.status}>
                  {user.status && localize(user.status, language)}
                </Slot>
              </p>
            )}
          </div>

          {/* Phones: the message button on its own row, then CV and GitHub (mockup at 360 px). */}
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Link
              to="/contact"
              className={`${linkButton} col-span-2 bg-primary text-primary-foreground hover:bg-primary-hover`}
            >
              <MessageSquare aria-hidden="true" />
              {t('profileHeader.message')}
            </Link>
            {/* Disabled until the CV exists (#9); aria-disabled keeps it focusable so the reason is heard. */}
            <Button variant="secondary" aria-disabled="true" aria-describedby="cv-unavailable">
              <Download aria-hidden="true" />
              {t('profileHeader.cv')}
            </Button>
            <a
              href={`https://github.com/${user.socials.github}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('profileHeader.github')}
              className={`${linkButton} w-9 bg-secondary px-0 text-secondary-foreground hover:bg-secondary/80 max-sm:min-w-11`}
            >
              <FolderGit2 aria-hidden="true" />
            </a>
            {/* Visible reason, outside the button so its name does not read it a second time. */}
            <p id="cv-unavailable" className="col-span-2 text-sm text-muted-foreground">
              {t('profileHeader.cvUnavailable')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Slot label={t('profileHeader.yearsSlot')} value={user.yearsOfExperience}>
              <Badge variant="secondary" className={badge}>
                <BriefcaseBusiness className="text-profile-accent" aria-hidden="true" />
                {t('personalCard.years', { count: user.yearsOfExperience })}
              </Badge>
            </Slot>
            <Slot label={t('profileHeader.stackSlot')} value={user.skills}>
              <Badge variant="secondary" className={badge}>
                <Code2 className="text-profile-accent" aria-hidden="true" />
                {user.skills
                  .slice(0, 3)
                  .map((skill) => skill.name)
                  .join(' \u00b7 ')}
              </Badge>
            </Slot>
            <Slot label={t('profileHeader.locationSlot')} value={user.location}>
              <Badge variant="secondary" className={badge}>
                <MapPin className="text-profile-accent" aria-hidden="true" />
                {location}
              </Badge>
            </Slot>
          </div>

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
    </div>
  );
};

export default PersonalCard;
