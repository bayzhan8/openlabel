import { defineConfig, devices } from '@playwright/test'

const port = process.env.PLAYWRIGHT_PORT ?? '4173'
const baseURL = new URL(process.env.VITE_BASE_PATH ?? '/', `http://127.0.0.1:${port}`).href

export default defineConfig({
  testDir: './e2e',
  use: { baseURL },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${Number(port)} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
