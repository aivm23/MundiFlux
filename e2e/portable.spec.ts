import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('the static root and local notices work without the Svelte runtime', async ({ browser, baseURL, request }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto('/');
  await expect(page).toHaveURL('/es/fx/');
  await expect(page.getByRole('heading', { name: 'Fortaleza de las divisas' })).toBeVisible();

  const fonts = await request.get('/manrope-OFL.txt');
  expect(fonts.status()).toBe(200);
  expect(await fonts.text()).toMatch(/SIL OPEN FONT LICENSE/i);

  const notices = await request.get('/avisos-terceros.txt');
  expect(notices.status()).toBe(200);
  const licenses = await notices.text();
  for (const name of ['svelte', 'fflate', 'd3-scale', 'd3-shape']) expect(licenses).toContain(name);
  expect(licenses).toContain('Permission is hereby granted');
  await page.close();
});

test('the distribution carries its licence and a 404 instead of the SPA fallback', async () => {
  const missing = await readFile('build/404.html', 'utf8');
  expect(missing).toContain('404');
  for (const path of ['/es/fx/', '/en/fx/']) expect(missing).toContain('href="' + path + '"');
  expect(await readFile('build/licencia.txt')).toEqual(await readFile('LICENSE'));
});

test('the static policy permits only the local app and the build’s own inline scripts', async ({ page }) => {
  const rules = await readFile('build/_headers', 'utf8');
  expect(rules).toMatch(/^\/\*\n/);
  for (const line of ['X-Content-Type-Options: nosniff', 'Referrer-Policy: no-referrer',
    'Permissions-Policy: camera=(), microphone=(), geolocation=()', 'Cache-Control: no-cache, no-transform']) {
    expect(rules).toContain(line);
  }
  const policy = rules.match(/Content-Security-Policy: (.*)/)?.[1] ?? '';
  expect(policy).toContain("default-src 'none'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("connect-src 'self'");
  expect(policy).toMatch(/script-src 'self'(?: 'sha256-[\w+/]+=')+;/);
  expect(policy).not.toMatch(/unsafe|https?:|\*/);

  const failures: string[] = [];
  await page.exposeFunction('reportViolation', (value: string) => failures.push(value));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => {
      (window as Window & { reportViolation?: (value: string) => void }).reportViolation?.(
        e.disposition + ' ' + e.effectiveDirective + ' ' + e.blockedURI + ' ' + e.lineNumber);
    });
  });
  // Vite preview does not apply the Pages response headers.
  for (const mode of ['Content-Security-Policy-Report-Only', 'Content-Security-Policy']) {
    await page.route('**/*', async route => {
      if (route.request().resourceType() !== 'document') return route.continue();
      const response = await route.fetch({ maxRedirects: 0 });
      await route.fulfill({ response, headers: { ...response.headers(), [mode]: policy } });
    });
    await page.goto('/');
    await expect(page.getByTestId('change')).toBeVisible();
    const announcements = page.locator('#svelte-announcer');
    await expect(announcements).toHaveAttribute('aria-live', 'assertive');
    await expect(announcements).toHaveCSS('clip-path', 'inset(50%)');
    await page.getByRole('button', { name: 'Cruces', exact: true }).click();
    await expect(page.getByRole('table', { name: /Matriz de cruces/ }).getByRole('button')).toHaveCount(110);
    await page.goto('/en/fx/');
    await expect(page.getByTestId('change')).toBeVisible();
    await page.getByRole('button', { name: 'Choose dates' }).click();
    await expect(page.getByRole('button', { name: 'Apply dates' })).toBeVisible();
    await page.unrouteAll({ behavior: 'wait' });
    expect(failures).toEqual([]);
  }
});
