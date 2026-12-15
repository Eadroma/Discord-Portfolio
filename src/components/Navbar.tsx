import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import icon from '/icon.png';
import { ModeToggle } from '@/components/mode-toggle';
import DiscordLoginButton from '@/components/loginButton';
import LocaleSwitcher from '@/components/LocaleSwitcher.tsx';

// Hash targets live in pages/Home.tsx, which scrolls to them and moves focus.
const sectionLinks = [
  { to: { pathname: '/', hash: '#projets' }, key: 'header.navigation.projects' },
  { to: { pathname: '/', hash: '#parcours' }, key: 'header.navigation.experience' },
  { to: '/contact', key: 'header.navigation.contact' },
] as const;

const linkClass =
  'flex min-h-11 items-center rounded-md px-2 text-body font-semibold text-muted-foreground transition-colors hover:text-foreground sm:min-h-0 sm:px-0';

const Navbar: React.FC = () => {
  const { t } = useTranslation();
  const { VITE_DISCORD_CLIENT_ID: clientId, VITE_DISCORD_REDIRECT_URI: redirectUri } = import.meta
    .env;

  const links = sectionLinks.map(({ to, key }) => (
    <Link key={key} to={to} className={linkClass}>
      {t(key)}
    </Link>
  ));

  return (
    <>
      <nav className="fixed inset-x-0 top-0 z-50 border-b bg-background px-3 sm:px-4">
        <div className="flex h-14 items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link to="/" className="flex min-h-11 min-w-11 items-center rounded-md">
              <img src={icon} alt={t('header.navigation.home')} className="h-7 w-auto" />
            </Link>
            <div className="hidden items-center gap-4 sm:flex">{links}</div>
          </div>

          <div className="flex items-center gap-2">
            <ModeToggle />
            <LocaleSwitcher />
            {/* Without a client id the login link only leads to a Discord error page. */}
            {clientId && <DiscordLoginButton clientId={clientId} redirectUri={redirectUri} />}
          </div>
        </div>
        {/* Below sm the top row is full (logo, theme, language, login), so the links get their own row. */}
        <div className="-mx-2 flex items-center gap-2 sm:hidden">{links}</div>
      </nav>
      <div className="h-25 sm:h-14" />
    </>
  );
};

export default Navbar;
