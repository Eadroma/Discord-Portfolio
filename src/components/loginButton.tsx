import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LogOut, ShieldCheck } from 'lucide-react';
import {
  avatarUrl,
  DISCORD_STATE_KEY,
  DISCORD_TOKEN_KEY,
  DISCORD_USER_KEY,
  readDiscordUser,
} from '@/lib/discord';
import type { DiscordUser } from '@/types/user';

interface DiscordLoginProps {
  clientId: string;
  /** Defaults to this origin's /auth/discord/callback. */
  redirectUri?: string;
}

const DiscordLogin: React.FC<DiscordLoginProps> = ({ clientId, redirectUri }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<DiscordUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Re-read on navigation, on login/logout in this tab, and on changes from other tabs
  useEffect(() => {
    setUser(readDiscordUser());
  }, [location.pathname]);

  // A click outside closes the menu even when the button never took focus (Safari doesn't focus clicked buttons).
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    const refresh = () => setUser(readDiscordUser());
    const onStorage = (e: StorageEvent) => e.key === DISCORD_USER_KEY && refresh();

    window.addEventListener('storage', onStorage);
    window.addEventListener('discord-auth-change', refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('discord-auth-change', refresh);
    };
  }, []);

  const login = () => {
    // The callback rejects any token whose state doesn't match, so other sites can't log a visitor in.
    const state = crypto.randomUUID();
    sessionStorage.setItem(DISCORD_STATE_KEY, state);
    const params = new URLSearchParams({
      response_type: 'token',
      client_id: clientId,
      scope: 'identify',
      // `||`: an empty VITE_DISCORD_REDIRECT_URI= line in .env counts as unset.
      redirect_uri: redirectUri || `${window.location.origin}/auth/discord/callback`,
      state,
    });
    window.location.href = `https://discord.com/api/oauth2/authorize?${params.toString()}`;
  };

  const logout = () => {
    localStorage.removeItem(DISCORD_USER_KEY);
    sessionStorage.removeItem(DISCORD_TOKEN_KEY);
    setUser(null);
    window.dispatchEvent(new Event('discord-auth-change'));
    void navigate('/');
  };

  const closeOnEscape = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    setMenuOpen(false);
    buttonRef.current?.focus();
  };

  if (!user) {
    return (
      // Quiet on purpose (design F): one primary button per screen, and this is not it. 44 px target.
      <Button
        variant="outline"
        onClick={login}
        aria-label={t('header.CTA.login')}
        className="h-11 min-w-11 bg-transparent px-3.5 text-body font-semibold text-foreground shadow-none hover:bg-secondary hover:text-foreground dark:border-border dark:bg-transparent dark:hover:bg-secondary"
      >
        <span className="sm:hidden">{t('header.CTA.loginShort')}</span>
        <span className="hidden sm:inline">{t('header.CTA.login')}</span>
      </Button>
    );
  }

  return (
    // Shown only while menuOpen: opens on click/tap/Enter; Escape, a second click, a click outside or focus leaving close it.
    <div
      ref={wrapperRef}
      className="relative"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMenuOpen(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={menuOpen}
        // Below sm only the avatar shows, so the button needs a name of its own; it starts with the visible text.
        aria-label={t('header.CTA.account', {
          name: user.globalName ? `${user.globalName} @${user.username}` : user.username,
        })}
        onClick={() => setMenuOpen((open) => !open)}
        onKeyDown={closeOnEscape}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md bg-secondary px-2 transition-colors hover:bg-accent"
      >
        {/* No status dot: the site does not know the visitor's Discord presence. */}
        <img src={avatarUrl(user, 48)} alt="" className="size-6 rounded-full" />
        <span className="hidden max-w-36 min-w-0 flex-col text-left sm:flex">
          <span className="truncate text-sm leading-tight font-semibold">
            {user.globalName ?? user.username}
          </span>
          {user.globalName && (
            <span className="truncate text-sm leading-tight text-muted-foreground">
              @{user.username}
            </span>
          )}
        </span>
      </button>

      <div
        className={`absolute top-full right-0 z-50 w-48 pt-1 transition-opacity duration-150 ease-out ${
          menuOpen ? 'visible opacity-100' : 'invisible opacity-0'
        }`}
      >
        {/* Shown to the admin only; /admin checks the session on the server anyway. */}
        {user.id === import.meta.env.VITE_ADMIN_DISCORD_ID && (
          <Link
            to="/admin"
            onKeyDown={closeOnEscape}
            className="mb-1 flex min-h-11 w-full items-center gap-2 rounded-md border bg-popover px-3 py-2 text-left text-sm font-medium shadow-lg hover:bg-secondary"
          >
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            {t('header.CTA.admin')}
          </Link>
        )}
        <button
          type="button"
          onClick={logout}
          onKeyDown={closeOnEscape}
          className="flex min-h-11 w-full items-center gap-2 rounded-md border bg-popover px-3 py-2 text-left text-sm font-medium text-destructive-text shadow-lg hover:bg-secondary"
        >
          <LogOut className="size-4" aria-hidden="true" />
          {t('header.CTA.logout')}
        </button>
      </div>
    </div>
  );
};

export default DiscordLogin;
