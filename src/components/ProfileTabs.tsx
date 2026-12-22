import React, { useLayoutEffect, useRef } from 'react';

export interface ProfileTab {
  id: string;
  label: string;
  panel: React.ReactNode;
}

interface ProfileTabsProps {
  /** Accessible name of the tab list. */
  label: string;
  tabs: ProfileTab[];
  selected: string;
  onSelect: (id: string) => void;
  /** Id of the tab list, for links and scrolling. */
  id?: string;
  className?: string;
}

// motion.md, "Onglets du profil": --ease-out, --dur-fast, --dur-base, --dist-sm. The Web Animations API needs literals.
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const FAST = 150;
const BASE = 240;
// The ink is drawn 100 px wide and scaled to the label, inset by the tab's horizontal padding (smaller below sm).
const INK_WIDTH = 100;
// The tab list's scroll margin is the fixed navbar's height (101 px below sm, 57 px from sm) plus this gap.
const SCROLL_GAP = 12;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Next tab for an arrow, Home or End key (wrapping), or undefined for any other key. */
function nextTab(ids: string[], current: string, key: string): string | undefined {
  const i = ids.indexOf(current);
  if (key === 'ArrowRight') return ids[(i + 1) % ids.length];
  if (key === 'ArrowLeft') return ids[(i - 1 + ids.length) % ids.length];
  if (key === 'Home') return ids[0];
  if (key === 'End') return ids.at(-1);
  return undefined;
}

/** ARIA tabs (roving tabIndex) with one sliding ink and a fading panel. Selection is controlled. */
const ProfileTabs: React.FC<ProfileTabsProps> = ({
  label,
  tabs,
  selected,
  onSelect,
  id,
  className,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const panelRefs = useRef(new Map<string, HTMLDivElement>());
  const shown = useRef(selected);
  // Set by a tab click or key: the next selection may bring the tab list back into view.
  const fromUser = useRef(false);

  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  // Ink: measured from the selected tab. A new selection slides from where the ink is;
  // the first placement, resizes, the font swap and label changes (tabs change width) jump.
  const placeInk = useRef((slide: boolean) => {
    const ink = inkRef.current;
    const tab = tabRefs.current.get(selectedRef.current);
    if (!ink || !tab) return;
    const inset = parseFloat(getComputedStyle(tab).paddingLeft) || 0;
    const transform = `translateX(${String(tab.offsetLeft + inset)}px) scaleX(${String(
      Math.max(0, tab.offsetWidth - 2 * inset) / INK_WIDTH,
    )})`;
    // Unchanged: leave a running slide alone.
    if (ink.style.transform === transform) return;
    if (!slide) ink.style.transition = 'none';
    ink.style.transform = transform;
    if (!slide) {
      // Commit the jump before the transition comes back.
      ink.getBoundingClientRect();
      ink.style.transition = '';
    }
  }).current;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let mounted = true;
    const jump = () => {
      if (mounted) placeInk(false);
    };
    jump();
    const observer = new ResizeObserver(jump);
    observer.observe(list);
    // A label can change width on its own (a count that arrives later).
    for (const tab of tabRefs.current.values()) observer.observe(tab);
    void document.fonts.ready.then(jump);
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [placeInk]);

  useLayoutEffect(() => {
    placeInk(true);
  }, [selected, placeInk]);

  // A shorter panel can leave the tab list above the screen: only then, bring it back just under the
  // fixed navbar (its scroll margin), smoothly unless motion is reduced. A visible list is left alone.
  // scrollIntoView does not move the focus, which stays on the tab.
  useLayoutEffect(() => {
    if (!fromUser.current) return;
    fromUser.current = false;
    const list = listRef.current;
    if (!list) return;
    const navbarBottom = (parseFloat(getComputedStyle(list).scrollMarginTop) || 0) - SCROLL_GAP;
    if (list.getBoundingClientRect().top >= navbarBottom) return;
    list.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
  }, [selected]);

  const select = (next: string) => {
    if (next !== selected) fromUser.current = true;
    onSelect(next);
  };

  // Panel: the old one goes at once, the new one fades in; a newer tab cancels the running entrance.
  useLayoutEffect(() => {
    if (shown.current === selected) return;
    shown.current = selected;
    for (const panel of panelRefs.current.values()) {
      for (const animation of panel.getAnimations()) animation.cancel();
    }
    const panel = panelRefs.current.get(selected);
    if (!panel) return;
    if (reduced()) {
      panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FAST });
    } else {
      panel.animate(
        [
          { opacity: 0, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: BASE, easing: EASE_OUT },
      );
    }
  }, [selected]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const next = nextTab(
      tabs.map((tab) => tab.id),
      selected,
      event.key,
    );
    if (!next) return;
    event.preventDefault();
    select(next);
    tabRefs.current.get(next)?.focus();
  };

  return (
    <div className={className}>
      <div
        ref={listRef}
        id={id}
        role="tablist"
        aria-label={label}
        className="relative flex scroll-mt-28 gap-0.5 overflow-x-auto rounded-xl border bg-card px-1.5 shadow-sm [scrollbar-width:none] sm:scroll-mt-[4.25rem] sm:gap-1 sm:px-4"
      >
        {tabs.map((tab) => {
          const active = tab.id === selected;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                if (el) tabRefs.current.set(tab.id, el);
                else tabRefs.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={`${tab.id}-tab`}
              aria-selected={active}
              aria-controls={`${tab.id}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                select(tab.id);
              }}
              onKeyDown={onKeyDown}
              // The ink alone is too faint in dark mode: the label marks the active tab too. The
              // invisible semibold copy (::after) keeps the width, so the weight change moves nothing.
              data-label={tab.label}
              className={`inline-flex min-h-13 shrink-0 flex-col items-center justify-center rounded-md px-2.5 text-body whitespace-nowrap outline-none transition-colors duration-(--dur-fast) after:invisible after:h-0 after:overflow-hidden after:font-semibold after:content-[attr(data-label)_/_""] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-3.5 ${active ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground'}`}
            >
              {tab.label}
            </button>
          );
        })}
        <span
          ref={inkRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[3px] w-[100px] origin-left rounded-t-[3px] bg-primary transition-transform duration-(--dur-base) ease-(--ease-out) motion-reduce:transition-none"
        />
      </div>

      <div className="mt-6">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            ref={(el) => {
              if (el) panelRefs.current.set(tab.id, el);
              else panelRefs.current.delete(tab.id);
            }}
            role="tabpanel"
            id={`${tab.id}-panel`}
            aria-labelledby={`${tab.id}-tab`}
            // Focusable so a panel that starts with text is reachable from its tab.
            tabIndex={0}
            hidden={tab.id !== selected}
            className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tab.panel}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ProfileTabs;
