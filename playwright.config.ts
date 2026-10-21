import { defineConfig } from '@playwright/test';

/** E2E: `npm run test:e2e` (sobe o Vite sozinho). O teste multiplayer exige Supabase em apps/web/.env.local. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 300_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { screenshot: 'only-on-failure', baseURL: process.env.URL ?? 'http://localhost:5174', viewport: { width: 1366, height: 860 } },
  webServer: process.env.URL ? undefined : { command: 'npm run dev -w @prancheta/web -- --port 5174 --strictPort', url: 'http://localhost:5174', reuseExistingServer: false, timeout: 120_000 },
});
