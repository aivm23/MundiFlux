import { execFile } from 'node:child_process';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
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

test('the distribution includes its licence and a bilingual 404 document', async () => {
  const missing = await readFile('build/404.html', 'utf8');
  expect(missing).toContain('404');
  for (const path of ['/es/fx/', '/en/fx/']) expect(missing).toContain('href="' + path + '"');
  expect(await readFile('build/licencia.txt')).toEqual(await readFile('LICENSE'));
});

test('Pages preparation rejects a build without the accessible Kit announcer', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'mundiflux-announcer-'));
  try {
    await cp('build', join(cwd, 'build'), { recursive: true });
    await cp('LICENSE', join(cwd, 'LICENSE'));
    const client = join(cwd, 'build/_app/immutable');
    const occurrences: string[] = [];
    for (const name of await readdir(client, { recursive: true })) {
      if (!name.endsWith('.js')) continue;
      const file = join(client, name);
      const code = await readFile(file, 'utf8');
      for (const _ of code.matchAll(/svelte-announcer/g)) occurrences.push(file);
    }
    expect(occurrences, 'Expected one unambiguous announcer in the shipped client').toHaveLength(1);
    const [file] = occurrences;
    const original = await readFile(file, 'utf8');
    const headers = join(cwd, 'build/_headers');
    await writeFile(headers, 'verified');
    for (const broken of [
      original.replace('svelte-announcer', 'missing-announcer'),
      original.replace(/(id="svelte-announcer"[^>]*?)class="sr"/, '$1style="position: absolute"')
    ]) {
      expect(broken).not.toBe(original);
      await writeFile(file, broken);
      await expect(promisify(execFile)(process.execPath, [resolve('scripts/pages.ts')], { cwd }))
        .rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Revisar el anunciador de SvelteKit') });
      expect(await readFile(headers, 'utf8')).toBe('verified');
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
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
    await page.getByRole('button', { name: /Convertir divisas/ }).click();
    await expect(page.getByRole('dialog').getByRole('textbox')).toBeFocused();
    await page.keyboard.press('Escape');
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
