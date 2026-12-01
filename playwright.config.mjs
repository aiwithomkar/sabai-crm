import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:5161';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1 --port 5161',
    url: baseURL + '/inbox',
    env: { DATA_MODE: 'mock', WHATSAPP_MODE: 'mock', AI_API_KEY: '', OPENROUTER_API_KEY: '' },
    reuseExistingServer: false
  }
});
