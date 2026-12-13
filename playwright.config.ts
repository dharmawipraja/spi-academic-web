import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

// The end-to-end test (SAK-12, `pnpm test:e2e`): staff makes the classes, the dosen fills absensi and nilai, the student
// sees them. It starts its own API (../academic-api/test/e2e-server.ts: a throwaway academic_e2e database with test
// accounts of its own) and its own vite, on ports nobody else uses, with the installed Chrome; e2e/teardown.ts drops the
// database. Not part of `pnpm check` or CI: it needs academic-api checked out next to this repo and its Postgres running.
export const ACCOUNTS = join(tmpdir(), 'academic-e2e-accounts.json')
const API = 'http://127.0.0.1:3200'
const WEB = 'http://localhost:5200'

export default defineConfig({
  testDir: 'e2e',
  // Not *.test.ts or *.spec.ts, which vitest would pick up
  testMatch: '*.e2e.ts',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: 'list',
  use: { baseURL: WEB, channel: 'chrome', viewport: { width: 1280, height: 900 }, timezoneId: 'Asia/Makassar', trace: 'retain-on-failure' },
  globalTeardown: './e2e/teardown.ts',
  webServer: [
    {
      command: 'node --env-file=.env test/e2e-server.ts',
      cwd: '../academic-api',
      // Answers 401 before a login, which counts as up
      url: `${API}/api/auth/me`,
      env: { PORT: '3200', APP_ORIGIN: WEB, LISTEN_HOST: '127.0.0.1', E2E_ACCOUNTS: ACCOUNTS },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    { command: 'pnpm exec vite --port 5200 --strictPort', url: WEB, env: { API_PROXY: API }, reuseExistingServer: false, timeout: 60_000 },
  ],
})
