import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ModeToggle } from '@/components/mode-toggle';
import DiscordLoginButton from '@/components/loginButton';
import LocaleSwitcher from '@/components/LocaleSwitcher.tsx';
import Slot from '@/components/Slot';
import { profile } from '@/content/profile';

// The router keeps the scroll position on the same page: links to '/' bring the visitor back to the top.
const scrollToTop = () => window.scrollTo({ top: 0 });

// '#projets' opens the Projects tab on the home page (pages/Home.tsx); case studies count as Projects.
const pageLinks = [
  { id: 'profile', to: '/', key: 'navbar.profile', onClick: scrollToTop },
  {
    id: 'projects',
    to: { pathname: '/', hash: '#projets' },
    key: 'header.navigation.projects',
    onClick: undefined,
  },
  { id: 'contact', to: '/contact', key: 'header.navigation.contact', onClick: undefined },
] as const;

const currentPage = (pathname: string, hash: string) =>
  pathname === '/' && hash !== '#projets'
    ? 'profile'
    : pathname === '/' || pathname.startsWith('/projets/')
      ? 'projects'
      : pathname === '/contact'
        ? 'contact'
        : null;

// Underline: scaleX 0→1 from the left (motion.md, Navbar); reduced motion shows it without movement.
const linkClass =
  'relative flex min-h-11 items-center rounded-md px-3 text-body font-semibold text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground aria-[current=page]:text-foreground after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-current after:transition-transform after:duration-(--dur-base) after:ease-(--ease-out) aria-[current=page]:after:scale-x-100 motion-reduce:after:transition-none';

const initials = profile.name
  .split(/\s+/)
  .map((word) => word.charAt(0))
  .join('')
  .slice(0, 2);

const Navbar: React.FC = () => {
  const { t } = useTranslation();
  const { pathname, hash } = useLocation();
  const current = currentPage(pathname, hash);
  const { VITE_DISCORD_CLIENT_ID: clientId, VITE_DISCORD_REDIRECT_URI: redirectUri } = import.meta
    .env;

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
      <header className="fixed inset-x-0 top-0 z-50 border-b bg-background px-3 sm:px-5">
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
            {/* The login button lives in loginButton.tsx; on phones it is 40 px wide, so widen it to a 44 px target here. */}
            {clientId && (
              <div className="max-sm:[&_button]:min-h-11 max-sm:[&_button]:min-w-11">
                <DiscordLoginButton clientId={clientId} redirectUri={redirectUri} />
              </div>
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
