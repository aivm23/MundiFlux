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
  const daily = page.getByRole('table', { name: 'Daily volatility against MF11' });
  await expect(daily.getByRole('row').filter({ hasText: 'CHF' })).toContainText('8.62%');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('daily volatility uses the same dates, shows sample size and never treats one return as zero', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Explorar', exact: true }).click();
  const panel = page.locator('main details');
  await panel.locator('summary').click();
  const ranking = panel.getByRole('table', { name: 'Volatilidad diaria frente a MF11' });
  await expect(panel).toContainText('1 variación diaria');
  await expect(panel).toContainText('al menos 3 sesiones');
  await expect(ranking).toHaveCount(0);
  await page.getByRole('slider').press('End');
  await expect(panel).toContainText('2 variaciones diarias');
  await expect(ranking.getByRole('rowheader')).toHaveText(['CHF', 'USD', 'JPY', 'CNY', 'SEK', 'EUR', 'NOK', 'GBP', 'NZD', 'CAD', 'AUD']);
  await expect(ranking.getByRole('row').filter({ hasText: 'CHF' })).toContainText('8,62 %');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2026-04-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-04-08');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  await expect(panel).toContainText('1 abr 2026 – 8 abr 2026');
  await expect(panel.getByRole('table', { name: 'Dispersión de las 11 divisas' }).getByRole('cell')).toHaveText(['0,57 %', '0,86 %']);
  await expect(panel).toContainText('3 variaciones diarias');
  await expect(ranking.getByRole('rowheader').first()).toHaveText('SEK');
  const krona = ranking.getByRole('row').filter({ hasText: 'SEK' });
  await expect(krona).toContainText('1,28 %');

  // Preview the last two sessions from a base with no committed ranking yet.
  await page.getByRole('slider').press('Home');
  await expect(ranking).toHaveCount(0);
  const plot = page.locator('.plot svg');
  const width = await plot.evaluate(svg => svg.clientWidth);
  const end = { position: { x: width - 2, y: 25 } };
  await plot.hover({ position: { x: Math.round(width * 2 / 3), y: 25 } });
  await expect(krona.getByRole('cell').first()).toHaveText('6');
  await expect(krona).toContainText('0,13 %');
  const rows = ranking.getByRole('rowheader');
  const order = await rows.allTextContents();
  await plot.hover(end);
  await expect(krona.getByRole('cell').first()).toHaveText('1');
  await expect(krona).toContainText('1,28 %');
  await expect(rows).toHaveText(order);
  await plot.click(end);
  await expect(rows.first()).toHaveText('SEK');
});
