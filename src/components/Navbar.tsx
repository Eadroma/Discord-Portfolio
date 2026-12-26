import React, { useSyncExternalStore } from 'react';
import { Link, useLocation, useMatch } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ModeToggle } from '@/components/mode-toggle';
import DiscordLoginButton from '@/components/loginButton';
import LocaleSwitcher from '@/components/LocaleSwitcher.tsx';
import Slot from '@/components/Slot';
import { PAGE_CONTENT_ID } from '@/components/PageTransition';
import { profile } from '@/content/profile';
import { DISCORD_USER_KEY, readDiscordUser } from '@/lib/discord';

// The fixed header: Contact measures it to scroll a focused element clear of it.
export const SITE_HEADER_ID = 'site-header';

// The router keeps the scroll position and focus on the same page: links to '/' bring the visitor back
// to the top (instant jump, no motion) and move the focus to the start of the main content, the
// page wrapper PageTransition already focuses on a path change.
const scrollToTop = () => {
  window.scrollTo({ top: 0 });
  document.getElementById(PAGE_CONTENT_ID)?.focus({ preventScroll: true });
};

// Profile covers the whole home page (every tab hash) and the case studies under /projets/:slug.
const pageLinks = [
  { id: 'profile', to: '/', key: 'navbar.profile', onClick: scrollToTop },
  { id: 'contact', to: '/contact', key: 'header.navigation.contact', onClick: undefined },
] as const;

const currentPage = (pathname: string) =>
  pathname === '/' || pathname.startsWith('/projets/')
    ? 'profile'
    : pathname === '/contact'
      ? 'contact'
      : null;

// Underline: scaleX 0→1 from the left (motion.md, Navbar); reduced motion shows it without movement.
const linkClass =
  'relative flex min-h-11 items-center rounded-md px-3 text-body font-semibold text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground aria-[current=page]:text-foreground after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-current after:transition-transform after:duration-(--dur-base) after:ease-(--ease-out) aria-[current=page]:after:scale-x-100 motion-reduce:after:transition-none';

// Contact has its own login button, which keeps the draft and comes back to /contact (#137): there the
// navbar drops its button for a signed-out visitor (#161), the account menu stays. Read during render,
// so the button never shows for a frame; same sources as DiscordLogin (this tab and other tabs).
const subscribeToDiscordUser = (onChange: () => void) => {
  const onStorage = (e: StorageEvent) => {
    if (e.key === DISCORD_USER_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('discord-auth-change', onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('discord-auth-change', onChange);
  };
};
const isSignedIn = () => readDiscordUser() !== null;
// The site is not rendered on a server: this only serves renderToStaticMarkup in tests.
const isSignedInOnServer = () => false;

const initials = profile.name
  .split(/\s+/)
  .map((word) => word.charAt(0))
  .join('')
  .slice(0, 2);

const Navbar: React.FC = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const current = currentPage(pathname);
  const signedIn = useSyncExternalStore(subscribeToDiscordUser, isSignedIn, isSignedInOnServer);
  // The router's own match (case and trailing slash ignored, like the Contact route): /contact/… keeps
  // the button. No placeholder: the controls stay against the edge.
  const onContact = useMatch('/contact') !== null;
  const showLogin = !onContact || signedIn;
  // One `import.meta.env.X` per line: Vitest's vi.stubEnv does not reach `import.meta\n.env`.
  const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
  const redirectUri = import.meta.env.VITE_DISCORD_REDIRECT_URI;

  const links = pageLinks.map(({ id, to, key, onClick }) => (
    <Link
      key={id}
      to={to}
      onClick={onClick}
      aria-current={current === id ? 'page' : undefined}
      className={linkClass}
    >
      {t(key)}
    </Link>
  ));

  return (
    <>
      <header
        id={SITE_HEADER_ID}
        className="fixed inset-x-0 top-0 z-50 border-b bg-background px-3 sm:px-5"
      >
        <div className="flex h-14 items-center gap-2">
          <Link
            to="/"
            onClick={scrollToTop}
            aria-label={
              Slot.isFilled(profile.name)
                ? t('navbar.homeLink', { name: profile.name })
                : t('header.navigation.home')
            }
            className="flex min-h-11 min-w-11 items-center gap-2.5 rounded-md font-bold"
          >
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center rounded-[10px] bg-primary text-[13px] font-extrabold text-primary-foreground"
            >
              {initials}
            </span>
            <span className="max-sm:hidden">
              <Slot label={t('navbar.nameSlot')} value={profile.name}>
                {profile.name}
              </Slot>
            </span>
          </Link>
          <nav aria-label={t('navbar.pages')} className="ml-4 hidden items-center gap-1 sm:flex">
            {links}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <ModeToggle />
            <LocaleSwitcher />
            {clientId && showLogin && (
              <DiscordLoginButton clientId={clientId} redirectUri={redirectUri} />
            )}
          </div>
        </div>
        {/* Below sm the top row is full (logo, theme, language, login), so the links get their own row. */}
        <nav aria-label={t('navbar.pages')} className="-mx-3 flex items-center sm:hidden">
          {links}
        </nav>
      </header>
      <div className="h-25 sm:h-14" />
    </>
  );
};

// A static, not a named export, so the file still only exports a component (react-refresh lint).
const NavbarWithLinks = Object.assign(Navbar, { pageLinks, currentPage });

export default NavbarWithLinks;
