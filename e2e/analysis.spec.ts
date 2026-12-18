import { expect, test } from '@playwright/test';

test('MF11 dispersion follows the base and cursor, not the pair or the last plotted session', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Explorar', exact: true }).click();
  const link = page.url();
  const summary = page.locator('summary').filter({ hasText: 'Análisis de MF11' });
  await expect(summary).toContainText('14 ene 2015 – 15 ene 2015');
  await summary.press('Enter');
  await expect(page).toHaveURL(link);
  const table = page.getByRole('table', { name: 'Dispersión de las 11 divisas' });
  await expect(table.getByRole('cell')).toHaveText(['4,21 %', '1,39 %']);
  await page.getByLabel('Divisa de origen').selectOption('USD');
  await expect(table.getByRole('cell')).toHaveText(['4,21 %', '1,39 %']);
  await page.getByRole('slider').press('Home');
  await expect(table.getByRole('cell')).toHaveText(['0,00 %', '0,00 %']);
  await page.getByRole('slider').press('End');
  await expect(table.getByRole('cell')).toHaveText(['4,50 %', '1,29 %']);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByRole('link', { name: 'English' }).click();
  const english = page.locator('summary').filter({ hasText: 'MF11 analysis' });
  await expect(english).toContainText('14 Jan 2015 – 16 Jan 2015');
  const spread = page.getByRole('table', { name: 'Dispersion across 11 currencies' });
  if (!await spread.isVisible()) await english.click();
  await expect(spread.getByRole('cell')).toHaveText(['4.50%', '1.29%']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
