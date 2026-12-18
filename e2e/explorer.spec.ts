import { test, expect } from '@playwright/test';

test('the original is local and the pair, date and table follow the cursor', async ({ page }) => {
  const remote: string[] = [];
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:4173/')) remote.push(r.url()); });
  await page.goto('/');
  const cursor = page.getByRole('slider', { name: 'Sesión' });
  await expect(cursor).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(12);
  await expect(page.getByRole('img', { name: 'MundiFlux' })).toBeVisible();
  const rate = page.getByTestId('rate');
  await expect(rate).toHaveText(/1 CHF = .+ EUR/);
  const plot = page.locator('.plot');
  await plot.hover({ position: { x: 40, y: 100 } });
  await expect(page.getByTestId('change')).toHaveText(/0,00/);
  await expect(page.locator('.reading')).toContainText('parten de 100');
  await plot.hover({ position: { x: 270, y: 100 } });
  const value = (await page.getByTestId('change').innerText()).match(/\d+,\d+/)![0];
  await expect(page.locator('.reading')).toContainText(value);
  await page.getByRole('button', { name: 'Invertir par' }).click();
  await expect(rate).toHaveText(/1 EUR = .+ CHF/);
  await page.getByLabel('Divisa de origen').selectOption('JPY');
  await expect(rate).toHaveText(/1 JPY = .+ CHF/);
  await page.getByRole('button', { name: '1A', exact: true }).click();
  await cursor.press('Home');
  await expect(page.getByTestId('change')).toHaveText(/0,00/);
  await expect(page.locator('tbody tr').first()).toContainText('0/10');
  await cursor.press('ArrowRight');
  const date = await cursor.getAttribute('aria-valuetext');
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  await expect(page.getByRole('table', { name: /Evolución/ })).toContainText(date!);
  expect(remote).toEqual([]);
});

test('a copied link restores the exact selection and rejects a different edition', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/es/fx/');
  await page.getByLabel('Divisa de destino').selectOption('USD');
  const cursor = page.getByRole('slider');
  await cursor.press('ArrowLeft');
  const rate = await page.getByTestId('rate').innerText();
  const value = await cursor.inputValue();
  await page.getByRole('button', { name: 'Compartir' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('pair=CHF-USD');
  const other = await context.newPage();
  await other.goto(link);
  await expect(other.getByTestId('rate')).toHaveText(rate);
  await expect(other.getByRole('slider')).toHaveValue(value);
  await other.goto(link.replace(/edition=[a-f0-9]+/, 'edition=otra'));
  await expect(other.getByRole('alert')).toContainText('edición');
  await expect(other.getByTestId('rate')).toHaveCount(0);
  await other.getByRole('button', { name: 'Abrir con datos actuales' }).click();
  await expect(other.getByTestId('rate')).toBeVisible();
});

test('narrow display keeps both series, theme and method reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/es/fx/');
  await expect(page.getByRole('slider')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Cambiar tema' }).click();
  await page.getByRole('button', { name: 'Metodología', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('MF11');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});
