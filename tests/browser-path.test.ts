import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('uses the configured Chromium executable on a different runner', async () => {
  const path = join(tmpdir(), 'runner tools', 'chromium');
  vi.stubEnv('MUNDIFLUX_CHROMIUM', path);
  const { default: config } = await import('../playwright.config.ts');
  expect(config.projects?.[0].use?.launchOptions?.executablePath).toBe(path);
});

it('keeps the local browser when not configured', async () => {
  vi.stubEnv('MUNDIFLUX_CHROMIUM', undefined);
  const { default: config } = await import('../playwright.config.ts');
  expect(config.projects?.[0].use?.launchOptions?.executablePath).toBe('/usr/bin/chromium');
});

it('does not launch a relative executable from the checkout', async () => {
  vi.stubEnv('MUNDIFLUX_CHROMIUM', 'bin/chromium');
  await expect(import('../playwright.config.ts')).rejects.toThrow('MUNDIFLUX_CHROMIUM debe ser una ruta absoluta.');
});
