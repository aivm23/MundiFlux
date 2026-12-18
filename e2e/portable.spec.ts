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
