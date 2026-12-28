// Test e2e di Cerottino (web) con Playwright e gli emulatori Firebase.
// Si lanciano con `npm run e2e` (vedi test/e2e/README.md).
import { defineConfig } from '@playwright/test';

const NOTIFICHE = ['documenti-notifiche-esporta', 'profili-armadietto-terapie-documenti', 'protezione', 'ricontrolli-revisione']
  .map(n => `**/scenari/${n}.spec.mjs`);

// I test calcolano date ("oggi", "domani") anche fuori dal browser: stesso fuso orario del browser,
// altrimenti tra mezzanotte e l'una (ora italiana) su GitHub, che è in UTC, i giorni non coincidono.
process.env.TZ = 'Europe/Rome';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.mjs',
  // Gli emulatori sono uno solo e i test li azzerano: un test alla volta.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: '../../e2e-report' }], ['github']]
    : [['list'], ['html', { open: 'never', outputFolder: '../../e2e-report' }]],
  outputDir: '../../e2e-risultati',
  use: {
    baseURL: 'http://127.0.0.1:8765',
    viewport: { width: 1200, height: 900 },
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    // Il service worker metterebbe in cache i file: nei test serve sempre la versione appena modificata.
    serviceWorkers: 'block',
    permissions: ['notifications', 'clipboard-read', 'clipboard-write'],
    acceptDownloads: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
  webServer: {
    command: 'node test/e2e/server.mjs',
    cwd: '../..',
    url: 'http://127.0.0.1:8765/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
  // Gli scenari che controllano i promemoria del sito usano Chromium completo: la versione ridotta ("headless shell")
  // nega sempre il permesso delle notifiche. Gli altri restano sulla versione ridotta, più veloce.
  projects: [
    { name: 'sito', testIgnore: NOTIFICHE },
    { name: 'notifiche', testMatch: NOTIFICHE, use: process.env.E2E_CHROMIUM ? {} : { channel: 'chromium' } },
  ],
});
