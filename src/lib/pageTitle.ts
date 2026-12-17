import { matchPath } from 'react-router-dom';
import type { TFunction } from 'i18next';
import { localize, profile } from '@/content/profile';

// Redirects at once: leaving it is the site's first real display, not a page change.
export const CALLBACK = '/auth/discord/callback';

/** The tab title of a path, in the current language. */
export const pageTitle = (pathname: string, t: TFunction, language: string | undefined) => {
  const name = profile.name;
  const page = (title: string) => t('pageTitle.page', { page: title, name });
  if (pathname === '/' || pathname === CALLBACK)
    return t('pageTitle.home', { name, job: localize(profile.jobTitle, language) });
  if (pathname === '/contact') return page(t('header.navigation.contact'));
  if (pathname === '/admin') return page(t('admin.title'));
  const slug = matchPath('/projets/:slug', pathname)?.params.slug;
  const project = slug ? profile.projects?.find((p) => p.slug === slug) : undefined;
  return page(project ? project.title : t('pageTitle.notFound'));
};
