import React, { lazy, Suspense } from 'react';
import { Navbar, ThemeProvider } from '@/components';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Home from '@/pages/Home.tsx';
import DiscordAuthCallback from '@/pages/DiscordAuthCallback';
import Contact from '@/pages/Contact.tsx';
import ProjectPage from '@/pages/Project.tsx';
import NotFound from '@/pages/NotFound.tsx';
import { Toaster } from 'sonner';
import { useTheme } from '@/components/theme-context';
import PageTransition from '@/components/PageTransition';

// Loaded on demand: visitors never download the admin code.
const Admin = lazy(() => import('@/pages/Admin.tsx'));

// On /admin the toasts sit above the publish bar (its height comes from PublishBar), never over Publier.
const ADMIN_OFFSET = { bottom: 'calc(var(--admin-bar-height, 0px) + 24px)' };
const ADMIN_MOBILE_OFFSET = { bottom: 'calc(var(--admin-bar-height, 0px) + 16px)' };

// Sonner keeps its own theme; this keeps its toasts in step with the site's.
const ThemedToaster: React.FC = () => {
  const { theme } = useTheme();
  const admin = useLocation().pathname.startsWith('/admin');
  return (
    <Toaster
      richColors
      position="bottom-center"
      theme={theme}
      offset={admin ? ADMIN_OFFSET : undefined}
      mobileOffset={admin ? ADMIN_MOBILE_OFFSET : undefined}
      // Sonner ignores reduced motion: keep only its fade there.
      toastOptions={{ className: 'motion-reduce:transition-opacity!' }}
      // Sonner's light texts miss 4.5:1 (error 4.35, success 4.26); contrast.test.ts checks these. Dark passes as is.
      style={
        theme === 'light'
          ? ({
              '--error-text': 'color-mix(in srgb, var(--destructive) 80%, var(--foreground))',
              '--success-text': 'var(--online-text)',
            } as React.CSSProperties)
          : undefined
      }
    />
  );
};

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ThemedToaster />
        <div className="min-h-dvh bg-background text-foreground">
          <Navbar />
          <main className="pb-8">
            <PageTransition>
              {(location) => (
                // One boundary around every page: a lazy page waits behind the faded-out one.
                <Suspense fallback={null}>
                  <Routes location={location}>
                    <Route path="/" element={<Home />} />
                    <Route path="/auth/discord/callback" element={<DiscordAuthCallback />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/projets/:slug" element={<ProjectPage />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              )}
            </PageTransition>
          </main>
        </div>
      </BrowserRouter>
    </ThemeProvider>
  );
};

export default App;
