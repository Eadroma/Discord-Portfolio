import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ExperienceCard, GithubRepo, PersonalCard, PinnedProjects } from '@/components';
import usePresence from '@/components/usePresence';

// Clears the fixed navbar: two rows (100px) below sm, one (56px) above.
const anchorClass = 'scroll-mt-28 outline-none sm:scroll-mt-20';

const Home: React.FC = () => {
  const { hash, key } = useLocation();
  const status = usePresence();

  // React Router does not scroll to #hash; key re-runs it when the same link is clicked again.
  useEffect(() => {
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (!target) return;
    const align = () => {
      target.scrollIntoView();
    };
    align();
    target.focus({ preventScroll: true });
    // GitHub repos load after this and push the sections down: follow the target until the visitor takes over.
    const observer = new ResizeObserver(align);
    observer.observe(document.body);
    const stop = () => {
      observer.disconnect();
    };
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    for (const e of events) window.addEventListener(e, stop, { once: true, passive: true });
    return () => {
      stop();
      for (const e of events) window.removeEventListener(e, stop);
    };
  }, [hash, key]);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-4 sm:px-4 md:gap-6">
      <div className="flex w-full flex-col gap-4 lg:flex-row lg:items-start">
        {/* Only online and idle have a display; dnd, offline or no answer show no indicator. */}
        <PersonalCard presence={status === 'online' || status === 'idle' ? status : undefined} />
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <div id="projets" tabIndex={-1} className={anchorClass}>
            <PinnedProjects />
          </div>
          <GithubRepo />
        </div>
      </div>
      <div id="parcours" tabIndex={-1} className={`w-full ${anchorClass}`}>
        <ExperienceCard />
      </div>
    </div>
  );
};

export default Home;
