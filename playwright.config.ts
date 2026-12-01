import { defineConfig, devices } from '@playwright/test';

/** Pruebas e2e contra el backend simulado (docs/ui-mock): nunca tocan el Supabase real. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/PortalZweite/',
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    trace: 'off',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
    { name: 'escritorio', use: { viewport: { width: 1366, height: 900 } } },
  ],
  webServer: {
    command: 'npm run build:mock && npm run preview:mock',
    url: 'http://localhost:4173/PortalZweite/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
