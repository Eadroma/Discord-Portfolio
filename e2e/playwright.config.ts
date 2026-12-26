import { defineConfig, devices } from '@playwright/test';

const port = 4173;

// The production build under vercel.json's headers (vite.config.ts copies them into `vite preview`),
// never `vite dev`: its HMR client injects scripts the CSP would block.
export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts', // not *.test.ts / *.spec.ts, which Vitest would pick up
  // Traces of failed runs: under node_modules, so Git, Prettier and ESLint skip them.
  outputDir: '../node_modules/.cache/playwright',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // vite build only: the type check (tsc -b) is the CI check job's.
    command: `npx vite build && npx vite preview --port ${port} --strictPort`,
    cwd: '..',
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
