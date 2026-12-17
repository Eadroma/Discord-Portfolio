import { useEffect, useRef } from 'react';

const STEP_MS = 60;
const MAX_STEPS = 3;
const TRANSITION =
  'opacity var(--dur-slow) var(--ease-out), transform var(--dur-slow) var(--ease-out)';

/** Stagger inside a batch: 60 ms per step, 180 ms at most. */
export const revealDelay = (position: number): number =>
  Math.min(Math.max(Math.floor(position), 0), MAX_STEPS) * STEP_MS;

// One observer for every element, so elements entering together form a batch.
const pending = new Map<Element, (delay: number) => void>();
let observer: IntersectionObserver | undefined;

function showBatch(targets: Element[]) {
  targets.forEach((target, position) => {
    const show = pending.get(target);
    if (!show) return;
    pending.delete(target);
    observer?.unobserve(target);
    show(revealDelay(position));
  });
  if (pending.size === 0) stop();
}

// The -8% margin never fires for an element that stays in the bottom 8% at maximum scroll.
function onScroll() {
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1) {
    showBatch([...pending.keys()]);
  }
}

function start() {
  observer = new IntersectionObserver(
    (entries) => {
      showBatch(entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target));
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  window.addEventListener('scroll', onScroll, { passive: true });
  return observer;
}

function stop() {
  observer?.disconnect();
  observer = undefined;
  window.removeEventListener('scroll', onScroll);
}

/**
 * Hides `el` and fades it in once it scrolls into view. Does nothing when the element is
 * already on screen, when motion is reduced, or without IntersectionObserver, so content
 * is never left hidden. Returns a cleanup that leaves the element visible.
 */
export function reveal(el: HTMLElement): () => void {
  if (
    typeof IntersectionObserver === 'undefined' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    el.getBoundingClientRect().top < window.innerHeight
  ) {
    return () => undefined;
  }

  const clearTransition = () => {
    el.style.transition = '';
    el.style.transitionDelay = '';
  };
  // Drop the inline transition afterwards so the element's own hover transitions apply again.
  const onEnd = (event: TransitionEvent) => {
    if (event.target === el && event.propertyName === 'opacity') clearTransition();
  };
  const show = (delay: number) => {
    el.addEventListener('transitionend', onEnd);
    el.addEventListener('transitioncancel', onEnd);
    el.dataset.reveal = 'shown';
    el.style.transition = TRANSITION;
    el.style.transitionDelay = `${String(delay)}ms`;
    el.style.opacity = '';
    el.style.transform = '';
  };

  (observer ?? start()).observe(el);
  pending.set(el, show);
  // Hidden only once the observer is watching: if anything above failed, the element stays visible.
  el.dataset.reveal = 'hidden';
  el.style.opacity = '0';
  el.style.transform = 'translateY(var(--dist-lg))';

  return () => {
    pending.delete(el);
    observer?.unobserve(el);
    if (pending.size === 0) stop();
    el.removeEventListener('transitionend', onEnd);
    el.removeEventListener('transitioncancel', onEnd);
    delete el.dataset.reveal;
    clearTransition();
    el.style.opacity = '';
    el.style.transform = '';
  };
}

/** Ref for an element that fades in when it scrolls into view, staggered with whatever enters with it. */
export default function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => (ref.current ? reveal(ref.current) : undefined), []);
  return ref;
}
