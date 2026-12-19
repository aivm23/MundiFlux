import { expect, test } from '@playwright/test';

test('MF11 analysis spans the full explorer below the chart and either side view', async ({ page }) => {
  await page.setViewportSize({ width: 1170, height: 780 });
  await page.goto('/es/fx/');
  const panel = page.locator('main details');
  await panel.locator('summary').press('Enter');
  for (const view of ['Clasificación', 'Cruces']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    const bounds = await panel.evaluate(el => {
      const main = el.closest('main')!;
      const { left, right, top } = el.getBoundingClientRect();
      const content = main.getBoundingClientRect();
      return { left: left - content.left, right: content.right - right,
        below: top >= main.querySelector('aside')!.getBoundingClientRect().bottom };
    });
    expect(bounds).toEqual({ left: 0, right: 0, below: true });
    await expect(panel.getByRole('table', { name: 'Correlaciones de MF11' })).toBeVisible();
  }
});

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

test('MF11 correlations only use the last 60 changes inside the selection up to the cursor', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2026-09-18');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-14');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  const panel = page.locator('main details');
  await expect(panel).toContainText('14 dic 2026');
  const link = page.url();
  await panel.locator('summary').press('Enter');
  const table = page.getByRole('table', { name: 'Correlaciones de MF11' });
  await expect(panel).toContainText('21 sept 2026 – 14 dic 2026');
  await expect(panel).toContainText('60 variaciones diarias');
  await expect(table.getByRole('cell')).toHaveCount(121);
  await expect(table.getByRole('columnheader')).toHaveText(['ρ', 'EUR', 'USD', 'CHF', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK']);
  const usd = table.getByRole('row').filter({ hasText: 'USD' }).getByRole('cell');
  await expect(usd).toHaveText(['−0,18', '+1,00', '+0,08', '−0,28', '+0,34', '+0,93', '+0,36', '−0,44', '−0,51', '−0,67', '−0,40']);
  await expect(page).toHaveURL(link);
  await page.getByLabel('Divisa de origen').selectOption('JPY');
  await expect(usd.nth(6)).toHaveText('+0,36');
  const cursor = page.getByRole('slider');
  await cursor.press('ArrowLeft');
  await expect(panel).toContainText('18 sept 2026 – 11 dic 2026');
  await expect(usd.nth(6)).toHaveText('+0,38');
  await cursor.press('ArrowLeft');
  await expect(table).toHaveCount(0);
  await expect(panel).toContainText('Falta 1 variación diaria');
  await cursor.press('Home');
  await expect(panel).toContainText('Faltan 60 variaciones diarias');
  await cursor.press('End');

  await page.setViewportSize({ width: 320, height: 660 });
  await page.getByRole('link', { name: 'English' }).click();
  const summary = panel.locator('summary');
  await expect(summary).toContainText('MF11 analysis');
  if (!await panel.getByRole('heading', { name: 'Which currencies moved together?' }).isVisible()) await summary.click();
  await expect(panel).toContainText('21 Sept 2026 – 14 Dec 2026');
  const mobileLink = page.url();
  await panel.getByLabel('Correlation row').selectOption('USD');
  const row = panel.getByRole('table', { name: 'Correlations for USD' });
  await expect(row.getByRole('row').filter({ hasText: 'SEK' })).toContainText('−0.67');
  const expand = panel.getByRole('button', { name: 'Full matrix' });
  // Tab may arrive before the browser delivers its next resize notification.
  await expect(panel.locator('.scroll')).toHaveAttribute('tabindex', '-1');
  const tabIndex = await expand.evaluate(async button => {
    (button as HTMLButtonElement).click();
    await Promise.resolve();
    return button.closest('section')!.querySelector<HTMLElement>('[role="region"]')!.tabIndex;
  });
  expect(tabIndex).toBe(0);
  await panel.getByRole('button', { name: 'View by row' }).press('Enter');
  await expand.press('Enter');
  const matrix = page.getByRole('table', { name: 'MF11 correlations' });
  await expect(matrix.getByRole('cell')).toHaveCount(121);
  const scroll = panel.getByRole('region', { name: 'MF11 correlations' });
  // Some browsers skip scroll containers unless the tab stop is explicit.
  await expect(scroll).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('Tab');
  await expect(scroll).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => scroll.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await expect(matrix.getByRole('row').filter({ hasText: 'CNY' }).getByRole('cell').nth(1)).toHaveText('+0.93');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect(page).toHaveURL(mobileLink);
});
