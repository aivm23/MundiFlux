import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  projects: [{ name: 'chromium', use: {
    browserName: 'chromium',
    launchOptions: { executablePath: '/usr/bin/chromium' }
  }}],
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'es-ES' },
  webServer: { command: 'pnpm preview --host 127.0.0.1 --port 4173 --strictPort', port: 4173 }
});
