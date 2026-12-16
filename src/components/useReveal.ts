import { useEffect, useRef } from 'react';

const DURATION_MS = 320;
const STEP_MS = 60;
const MAX_STEPS = 3;

/** Stagger inside a batch: 60 ms per step, 180 ms at most. */
export const revealDelay = (index: number): number =>
  Math.min(Math.max(Math.floor(index), 0), MAX_STEPS) * STEP_MS;

/**
 * Hides `el` and fades it in once it scrolls into view. Does nothing when the element is
 * already on screen, when motion is reduced, or without IntersectionObserver, so content
 * is never left hidden. Returns a cleanup that leaves the element visible.
 */
export function reveal(el: HTMLElement, index = 0): () => void {
  if (
    typeof IntersectionObserver === 'undefined' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    el.getBoundingClientRect().top < window.innerHeight
  ) {
    return () => undefined;
  }

  const delay = revealDelay(index);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = () => {
    el.dataset.reveal = 'shown';
    el.style.transition = `opacity ${String(DURATION_MS)}ms var(--ease-out), transform ${String(DURATION_MS)}ms var(--ease-out)`;
    el.style.transitionDelay = `${String(delay)}ms`;
    el.style.opacity = '';
    el.style.transform = '';
    // Drop the inline transition afterwards so the element's own hover transitions apply again.
    timer = setTimeout(() => {
      el.style.transition = '';
      el.style.transitionDelay = '';
    }, DURATION_MS + delay);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        show();
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  observer.observe(el);
  // Hidden only once the observer is watching: if anything above failed, the element stays visible.
  el.dataset.reveal = 'hidden';
  el.style.opacity = '0';
  el.style.transform = 'translateY(12px)';

  return () => {
    observer.disconnect();
    clearTimeout(timer);
    delete el.dataset.reveal;
    el.style.transition = '';
    el.style.transitionDelay = '';
    el.style.opacity = '';
    el.style.transform = '';
  };
}

/** Ref for an element that fades in when it scrolls into view; `index` staggers a batch. */
export default function useReveal<T extends HTMLElement>(index = 0) {
  const ref = useRef<T>(null);
  useEffect(() => (ref.current ? reveal(ref.current, index) : undefined), [index]);
  return ref;
}
