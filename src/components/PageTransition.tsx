import React, { startTransition, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, type Location } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CALLBACK, pageTitle } from '@/lib/pageTitle';

// Values from motion.md ("Transitions entre pages").
const EASE_IN = 'cubic-bezier(0.55, 0, 1, 0.45)';
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const FAST = 150;
const BASE = 240;

/** Id of the focusable wrapper around the page: the start of the main content. */
export const PAGE_CONTENT_ID = 'page-content';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Fades the old page out, then the new one in, on a path change (a hash change alone
 * swaps without motion). Never shows two pages: a click during the exit ends it at once.
 */
const PageTransition: React.FC<{ children: (location: Location) => React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const [shown, setShown] = useState(location);
  const ref = useRef<HTMLDivElement>(null);
  const exit = useRef<Animation | null>(null);
  const target = useRef(location);
  const changed = useRef(false);

  useEffect(() => {
    target.current = location;
    if (location === shown) return;
    // startTransition: a lazy page (admin) keeps the faded-out page until its code arrives.
    const swap = () => {
      startTransition(() => {
        setShown(target.current);
      });
    };
    if (location.pathname === shown.pathname || shown.pathname === CALLBACK) {
      // Back to the page that was leaving: undo its exit.
      if (exit.current) {
        exit.current.onfinish = null;
        exit.current.cancel();
        exit.current = null;
      }
      changed.current = shown.pathname !== CALLBACK && location.pathname !== shown.pathname;
      swap();
      return;
    }
    changed.current = true;
    if (exit.current) {
      exit.current.finish();
      return;
    }
    const el = ref.current;
    if (!el) return;
    el.getAnimations().forEach((a) => {
      a.cancel();
    });
    // Opacity only: a transform on this wrapper would make it the box of the page's position: fixed bars.
    const animation = el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FAST,
      easing: EASE_IN,
      fill: 'forwards',
    });
    exit.current = animation;
    animation.onfinish = swap;
  }, [location, shown]);

  // Runs before paint, so the new page never shows without its entrance.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !changed.current) return;
    changed.current = false;
    exit.current?.cancel();
    exit.current = null;
    // A page reached with a #hash keeps its scroll and focus: only Home has anchors, and it handles them.
    if (!shown.hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      el.focus({ preventScroll: true });
    }
    el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: reduced() ? FAST : BASE,
      easing: EASE_OUT,
    });
  }, [shown]);

  const title = pageTitle(shown.pathname, t, i18n.resolvedLanguage);
  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <div
      ref={ref}
      id={PAGE_CONTENT_ID}
      tabIndex={-1}
      role="region"
      aria-label={title}
      className="outline-none"
    >
      {children(shown)}
    </div>
  );
};

export default PageTransition;
