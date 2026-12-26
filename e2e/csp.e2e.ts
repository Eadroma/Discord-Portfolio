import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

const root = path.resolve(import.meta.dirname, '..');
const readJson = (file: string): unknown => JSON.parse(readFileSync(path.join(root, file), 'utf8'));

// Read, never copied: the test checks the policy that ships.
const vercel = readJson('vercel.json') as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const csp = vercel.headers
  .flatMap((rule) => rule.headers)
  .find((header) => header.key === 'Content-Security-Policy')?.value;
const firstProject = (
  readJson('src/content/profile.json') as { projects: { slug: string; title: string }[] }
).projects.at(0);

// Each page with what shows it really rendered (a crash before the fetch would also mean no violation).
const pages: { path: string; ready: (page: Page) => Locator }[] = [
  { path: '/', ready: (page) => page.locator('#projets-panel') },
  // Tab ids, not labels: the browser language picks en or fr.
  { path: '/#parcours', ready: (page) => page.locator('#parcours-panel') },
  { path: '/#depots', ready: (page) => page.getByText('demo-repo-1') },
  { path: '/contact', ready: (page) => page.locator('form') },
  {
    path: `/projets/${firstProject?.slug ?? ''}`,
    // Its title, not any h1: the 404 page has one too.
    ready: (page) =>
      page.getByRole('heading', { level: 1, name: firstProject?.title ?? '', exact: true }),
  },
  { path: '/admin', ready: (page) => page.locator('a[href="/api/auth/login"]') },
  { path: '/page-qui-n-existe-pas', ready: (page) => page.locator('h1') },
];

// Invented data only: no real account, token or id.
const fakeRepos = [1, 2, 3].map((id) => ({
  id,
  name: `demo-repo-${id}`,
  description: `Dépôt de démonstration ${id}`,
  html_url: `https://github.com/demo-user/demo-repo-${id}`,
  stargazers_count: id,
  language: ['TypeScript', 'Rust', 'Python'][id - 1],
  pushed_at: `2026-0${id}-01T00:00:00Z`,
  fork: false,
  archived: false,
}));
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

/**
 * Every request leaving the preview server is answered here, so the run needs no network and no
 * GitHub quota. A request the CSP blocks never gets this far: the browser refuses it first.
 */
async function mockNetwork(page: Page, baseURL: string) {
  await page.route('**/*', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === new URL(baseURL).origin) {
      // No serverless functions under `vite preview`: a signed-out visitor.
      if (url.pathname.startsWith('/api/'))
        return route.fulfill({ status: 401, json: { error: 'unauthorized' } });
      return route.continue();
    }
    if (url.hostname === 'api.github.com') return route.fulfill({ json: fakeRepos });
    if (url.hostname === 'discord.com')
      return route.fulfill({ json: { id: '1', username: 'demo-user', avatar: null } });
    if (request.resourceType() === 'image')
      return route.fulfill({ contentType: 'image/png', body: pixel });
    return route.fulfill({ status: 404, body: '' });
  });
}

test.beforeAll(() => {
  expect(csp, 'vercel.json has no Content-Security-Policy').toBeTruthy();
  expect(firstProject, 'src/content/profile.json has no project').toBeTruthy();
});

for (const { path: pagePath, ready } of pages) {
  test(`no CSP violation on ${pagePath}`, async ({ page, baseURL }) => {
    const violations: string[] = [];
    await page.exposeFunction('reportCspViolation', (directive: string, blocked: string) => {
      violations.push(`${pagePath}: ${directive} blocked ${blocked}`);
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        const report = (window as unknown as Record<string, (...args: string[]) => unknown>)
          .reportCspViolation;
        void report(event.effectiveDirective, event.blockedURI || event.sourceFile);
      });
    });
    page.on('console', (message) => {
      const text = message.text();
      if (text.includes('Content Security Policy') || text.includes('Refused to'))
        violations.push(`${pagePath}: ${text}`);
    });
    await mockNetwork(page, baseURL ?? '');

    const response = await page.goto(pagePath);
    // The policy really is served, or the run would prove nothing.
    expect(response?.headers()['content-security-policy']).toBe(csp);
    const shown = ready(page).first();
    // A blocked request can keep the page from rendering: report the violation first, then that.
    await shown.waitFor({ timeout: 5_000 }).catch(() => undefined);
    await page.waitForLoadState('networkidle');
    // Lets late events (lazy chunks, images) arrive.
    await page.waitForTimeout(300);

    expect(violations, `CSP violations:\n${violations.join('\n')}`).toEqual([]);
    await expect(shown).toBeVisible();
  });
}

test('assets get the long cache of vercel.json', async ({ page }) => {
  const cacheRule = vercel.headers.find((rule) => rule.source.startsWith('/assets/'));
  const cacheControl = cacheRule?.headers.find((header) => header.key === 'Cache-Control')?.value;
  expect(cacheControl, 'vercel.json has no /assets/ Cache-Control').toBeTruthy();

  const script = page.waitForResponse((response) => response.url().includes('/assets/'));
  await page.goto('/');
  const response = await script;
  expect(response.headers()['cache-control']).toBe(cacheControl);
  expect(response.headers()['content-security-policy']).toBe(csp);
});
