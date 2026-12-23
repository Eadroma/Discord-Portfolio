import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { FolderGit2, Link2, MessageSquare } from 'lucide-react';
import { localize, profile as user } from '@/content/profile';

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

export default PersonalCard;
