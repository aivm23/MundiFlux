import { expect, test } from '@playwright/test';

test('BIS months and both indices are independent of the daily comparison', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: '1M', exact: true }).click();
  await expect(page).toHaveURL(/base=/);
  const url = page.url();
  const cursor = page.getByRole('slider');
  const date = await cursor.inputValue();
  const launch = page.getByRole('button', { name: 'Tipos efectivos', exact: true });
  await expect(launch).toHaveAttribute('aria-haspopup', 'dialog');
  await launch.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Tipos de cambio efectivos del BIS' });
  await expect(dialog.getByRole('heading')).toBeFocused();
  const start = dialog.getByRole('combobox', { name: 'Desde' });
  const end = dialog.getByRole('combobox', { name: 'Hasta' });
  await expect(start).toHaveValue('2025-11');
  await expect(end).toHaveValue('2026-11');
  await expect(start.locator('option')).toHaveCount(260);
  await expect(start.locator('option:last-child')).toBeDisabled();
  await expect(end.locator('option[value="2025-11"]')).toBeDisabled();
  await expect(dialog.getByRole('rowheader')).toHaveCount(11);
  await expect(dialog.getByRole('columnheader')).toHaveText(['Divisa', /Nominal.*NEER/, /Real.*REER/]);
  await expect(dialog.getByRole('row', { name: /^EUR/ })).toContainText(/−3,10\s%.*−2,97\s%/);
  await start.selectOption('2026-10');
  const yen = dialog.getByRole('row', { name: /^JPY/ });
  await expect(yen.getByRole('cell')).toHaveText([
    /−0,22\s%.*69,25.*69,10/, /\+0,31\s%.*66,97.*67,18/
  ]);
  await expect(dialog.locator('time')).toHaveText('19 dic 2026');
  await expect(dialog.getByRole('link', { name: /BIS/ }).first()).toHaveAttribute('href', 'https://data.bis.org/topics/EER');
  await dialog.locator('summary').click();
  await expect(dialog.getByText(/pesos.*trien/i)).toBeVisible();
  await expect(dialog.getByText(/revisiones/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await expect(page).toHaveURL(url);
  await expect(cursor).toHaveValue(date);
});

test('the English monthly comparison fits a phone even when the ECB archive is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.route('**/*.zip', route => route.abort());
  const external: string[] = [];
  await page.goto('/en/fx/');
  const origin = new URL(page.url()).origin;
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external.push(request.url()); });
  await expect(page.getByRole('alert')).toContainText('ECB archive');
  const launch = page.getByRole('button', { name: 'Effective exchange rates', exact: true });
  await expect(launch).toBeVisible();
  await launch.click();
  const dialog = page.getByRole('dialog', { name: 'BIS effective exchange rates' });
  await dialog.getByRole('combobox', { name: 'From' }).selectOption('2005-04');
  await expect(dialog.getByRole('row', { name: /^EUR/ })).toContainText(/\+11\.77%.*−11\.34%/);
  await dialog.getByRole('combobox', { name: 'To' }).selectOption('2025-11');
  await expect(dialog.getByRole('row', { name: /^EUR/ })).toContainText(/95\.49.*110\.15.*113\.47.*103\.68/);
  await expect(dialog.locator('time')).toHaveText('19 Dec 2026');
  await expect(dialog.getByText(/relative consumer prices/)).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await dialog.getByRole('columnheader').first().evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const axes = await dialog.locator('td svg').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().width));
  expect(axes).toHaveLength(22);
  expect(Math.max(...axes) - Math.min(...axes)).toBeLessThan(0.1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.mouse.click(2, 2);
  await expect(dialog).not.toBeVisible();
  await expect(launch).toBeFocused();
  expect(external).toEqual([]);
});
