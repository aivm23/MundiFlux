import { isAbsolute } from 'node:path';
import { defineConfig } from '@playwright/test';

const executablePath = process.env.MUNDIFLUX_CHROMIUM ?? '/usr/bin/chromium';
if (!isAbsolute(executablePath)) throw Error('MUNDIFLUX_CHROMIUM debe ser una ruta absoluta.');

export default defineConfig({
  testDir: 'e2e',
  projects: [{ name: 'chromium', use: {
    browserName: 'chromium',
    launchOptions: { executablePath }
  }}],
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'es-ES' },
  webServer: { command: 'pnpm preview --host 127.0.0.1 --port 4173 --strictPort', port: 4173 }
});
