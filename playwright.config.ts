import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the real FastAPI backend.
 *
 * Playwright starts its own isolated stack so it never touches the dev servers
 * or the demo database:
 *   - backend  http://localhost:8001 with a separate SQLite file e2e.db (re-seeded on every run)
 *   - frontend http://localhost:5174 pointed at that backend
 * The backend repo is expected next to this one: ../fitness-backend (with .venv).
 */
const BACKEND_PORT = 8001;
const FRONTEND_PORT = 5174;
const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
const isWindows = process.platform === 'win32';
const py = isWindows ? '.venv\\Scripts\\python' : '.venv/bin/python';

export default defineConfig({
  testDir: './e2e',
  // Tests share one seeded database, so run them one after another.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  // Hard cap for the whole run so a stuck server or test can never hang it.
  globalTimeout: 5 * 60_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: FRONTEND_URL,
    locale: 'uk-UA',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    {
      command: `${py} -m app.seed && ${py} -m uvicorn app.main:app --port ${BACKEND_PORT}`,
      cwd: '../fitness-backend',
      url: `http://localhost:${BACKEND_PORT}/api/tariffs`,
      env: {
        FITNESS_DATABASE_URL: 'sqlite:///./e2e.db',
        FITNESS_CORS_ORIGINS: JSON.stringify([FRONTEND_URL, `http://127.0.0.1:${FRONTEND_PORT}`]),
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `node node_modules/vite/bin/vite.js --port ${FRONTEND_PORT} --strictPort`,
      url: FRONTEND_URL,
      env: { VITE_API_URL: `http://localhost:${BACKEND_PORT}/api` },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
