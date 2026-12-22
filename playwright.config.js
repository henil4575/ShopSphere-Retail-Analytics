import { defineConfig, devices } from '@playwright/test'

const API = 4100
const WEB = 4173

// Runs the built site against a real API with its own throwaway database and practice payments.
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { actionTimeout: 10_000, baseURL: `http://localhost:${WEB}`, trace: 'retain-on-failure', timezoneId: 'America/New_York' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'], testIgnore: 'store.spec.js' },
  ],
  webServer: [
    {
      command: 'node server/src/index.js',
      // Pinned, so a developer's own .env can't point the tests at a real database or a real Stripe account.
      env: { NODE_ENV: 'test', PORT: String(API), CLIENT_URL: `http://localhost:${WEB}`, MONGODB_URI: '', STRIPE_SECRET_KEY: '', STRIPE_PUBLISHABLE_KEY: '', STRIPE_WEBHOOK_SECRET: '' },
      url: `http://localhost:${API}/api/health`,
      timeout: 180_000,
    },
    {
      command: `npm run build -w client && npm run preview -w client -- --port ${WEB} --strictPort`,
      env: { API_URL: `http://localhost:${API}` },
      url: `http://localhost:${WEB}`,
      timeout: 120_000,
    },
  ],
})
