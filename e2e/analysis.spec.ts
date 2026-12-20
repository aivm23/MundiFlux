import { expect, test } from '@playwright/test';
import { compareFranc } from './franc';

test('MF11 analysis spans the full explorer below the chart and either side view', async ({ page }) => {
  await page.setViewportSize({ width: 1170, height: 780 });
  await page.goto('/es/fx/');
  const launch = page.getByRole('button', { name: /Análisis de MF11/ });
  const panel = page.getByRole('dialog', { name: '¿Cómo se movieron las once divisas?' });
  await expect(launch).toHaveAttribute('aria-haspopup', 'dialog');
  for (const view of ['Clasificación', 'Cruces']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    const bounds = await launch.evaluate(el => {
      const main = el.closest('main')!;
      const { left, right, top, bottom } = el.getBoundingClientRect();
      const content = main.getBoundingClientRect();
      return { left: left - content.left, right: content.right - right,
        below: top >= main.querySelector('aside')!.getBoundingClientRect().bottom,
        beforeQuestions: bottom <= main.querySelector('#questions')!.getBoundingClientRect().top };
    });
    expect(bounds).toEqual({ left: 0, right: 0, below: true, beforeQuestions: true });
    const url = page.url();
    await launch.press('Enter');
    await expect(panel.getByRole('heading', { name: '¿Cómo se movieron las once divisas?' })).toBeFocused();
    expect(await panel.evaluate(el => el.matches(':modal') && el.clientWidth >= innerWidth * .9)).toBe(true);
    await expect(panel.getByRole('table', { name: 'Correlaciones de MF11' })).toBeVisible();
    await panel.getByRole('button', { name: 'Cerrar' }).click();
    await expect(launch).toBeFocused();
    await expect(page).toHaveURL(url);
  }
});

test('opening analysis by keyboard after jumping to Questions keeps the page in place', async ({ page }) => {
  await page.setViewportSize({ width: 1170, height: 780 });
  await page.goto('/en/fx/');
  await page.getByRole('button', { name: 'Questions', exact: true }).click();
  const launch = page.getByRole('button', { name: /MF11 analysis/ });
  await launch.focus();
  const before = await page.evaluate(() => window.scrollY);
  await launch.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('table', { name: 'MF11 correlations' }).scrollIntoViewIfNeeded();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(launch).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test('MF11 dispersion follows the base and cursor, not the pair or the last plotted session', async ({ page }) => {
  await page.goto('/es/fx/');
  await compareFranc(page);
  const link = page.url();
  const launch = page.getByRole('button', { name: /Análisis de MF11/ });
  await expect(launch).toContainText('14 ene 2015 – 15 ene 2015');
  await launch.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('14 ene 2015 – 15 ene 2015');
  await expect(page).toHaveURL(link);
  const table = page.getByRole('table', { name: 'Dispersión de las 11 divisas' });
  await expect(table.getByRole('cell')).toHaveText(['4,21 %', '1,39 %']);
  await page.keyboard.press('Escape');
  await page.getByLabel('Divisa de origen').selectOption('USD');
  await launch.press('Enter');
  await expect(table.getByRole('cell')).toHaveText(['4,21 %', '1,39 %']);
  await page.keyboard.press('Escape');
  await page.getByRole('slider').press('Home');
  await launch.press('Enter');
  await expect(table.getByRole('cell')).toHaveText(['0,00 %', '0,00 %']);
  await page.keyboard.press('Escape');
  await page.getByRole('slider').press('End');
  await launch.press('Enter');
  await expect(table.getByRole('cell')).toHaveText(['4,50 %', '1,29 %']);

  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByRole('link', { name: 'English' }).click();
  const english = page.getByRole('button', { name: /MF11 analysis/ });
  await expect(english).toContainText('14 Jan 2015 – 16 Jan 2015');
  const spread = page.getByRole('table', { name: 'Dispersion across 11 currencies' });
  await english.click();
  await expect(spread.getByRole('cell')).toHaveText(['4.50%', '1.29%']);
  const daily = page.getByRole('table', { name: 'Daily volatility against MF11' });
  await expect(daily.getByRole('row').filter({ hasText: 'CHF' })).toContainText('8.62%');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('daily volatility uses the same dates, shows sample size and never treats one return as zero', async ({ page }) => {
  await page.goto('/es/fx/');
  await compareFranc(page);
  const panel = page.getByRole('dialog');
  const launch = page.getByRole('button', { name: /Análisis de MF11/ });
  await launch.press('Enter');
  const ranking = panel.getByRole('table', { name: 'Volatilidad diaria frente a MF11' });
  await expect(panel).toContainText('1 variación diaria');
  await expect(panel).toContainText('al menos 3 sesiones');
  await expect(ranking).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('slider').press('End');
  await launch.press('Enter');
  await expect(panel).toContainText('2 variaciones diarias');
  await expect(ranking.getByRole('rowheader')).toHaveText(['CHF', 'USD', 'JPY', 'CNY', 'SEK', 'EUR', 'NOK', 'GBP', 'NZD', 'CAD', 'AUD']);
  await expect(ranking.getByRole('row').filter({ hasText: 'CHF' })).toContainText('8,62 %');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2026-04-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-04-08');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  await launch.press('Enter');
  await expect(panel).toContainText('1 abr 2026 – 8 abr 2026');
  await expect(panel.getByRole('table', { name: 'Dispersión de las 11 divisas' }).getByRole('cell')).toHaveText(['0,57 %', '0,86 %']);
  await expect(panel).toContainText('3 variaciones diarias');
  await expect(ranking.getByRole('rowheader').first()).toHaveText('SEK');
  const krona = ranking.getByRole('row').filter({ hasText: 'SEK' });
  await expect(krona).toContainText('1,28 %');

  await page.keyboard.press('Escape');
  await page.getByRole('slider').press('Home');
  await launch.press('Enter');
  await expect(ranking).toHaveCount(0);
  await page.keyboard.press('Escape');
  const plot = page.locator('.plot svg');
  const width = await plot.evaluate(svg => svg.clientWidth);
  const end = { position: { x: width - 2, y: 25 } };
  await plot.hover({ position: { x: Math.round(width * 2 / 3), y: 25 } });
  await expect(launch).toContainText('7 abr 2026');
  await plot.click({ position: { x: Math.round(width * 2 / 3), y: 25 } });
  await launch.press('Enter');
  await expect(krona.getByRole('cell').first()).toHaveText('6');
  await expect(krona).toContainText('0,13 %');
  await page.keyboard.press('Escape');
  await plot.hover(end);
  await expect(launch).toContainText('8 abr 2026');
  await plot.click(end);
  await launch.press('Enter');
  await expect(krona.getByRole('cell').first()).toHaveText('1');
  await expect(krona).toContainText('1,28 %');
  await expect(ranking.getByRole('rowheader').first()).toHaveText('SEK');
});

test('changing the correlation window moves its start but not the comparison or cursor', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2025-12-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-14');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  const launch = page.getByRole('button', { name: /Análisis de MF11/ });
  await expect(launch).toContainText('14 dic 2026');
  const url = page.url();
  await launch.press('Enter');
  const panel = page.getByRole('dialog');
  const picker = panel.getByRole('group', { name: 'Variaciones diarias' });
  const size = (n: string) => picker.getByRole('button', { name: n, exact: true });
  const table = panel.getByRole('table', { name: 'Correlaciones de MF11' });
  const usdCad = table.getByRole('row').filter({ hasText: 'USD' }).getByRole('cell').nth(6);
  await expect(size('60')).toHaveAttribute('aria-pressed', 'true');
  await expect(usdCad).toHaveText('+0,36');
  for (const [n, start, count, value] of [
    ['120', '29 jun 2026', '121 sesiones (unos seis meses)', '+0,30'],
    ['252', '17 dic 2025', '253 sesiones (aproximadamente un año)', '+0,54']
  ]) {
    await size(n).press('Enter');
    await expect(size(n)).toHaveAttribute('aria-pressed', 'true');
    await expect(panel).toContainText('Tramo utilizado: ' + start + ' – 14 dic 2026');
    await expect(panel).toContainText(count);
    await expect(panel).toContainText('264 variaciones diarias');
    await expect(table.getByRole('cell')).toHaveCount(121);
    await expect(usdCad).toHaveText(value);
    await expect(page).toHaveURL(url);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', '14 dic 2026');
  await page.getByRole('slider').press('ArrowLeft');
  await launch.press('Enter');
  await expect(size('252')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel).toContainText('Tramo utilizado: 16 dic 2025 – 11 dic 2026');
});

test('MF11 correlations default to the last 60 changes inside the selection up to the cursor', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2026-09-18');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-14');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  const panel = page.getByRole('dialog');
  const launch = page.getByRole('button', { name: /Análisis de MF11/ });
  await expect(launch).toContainText('14 dic 2026');
  const link = page.url();
  await launch.press('Enter');
  const table = page.getByRole('table', { name: 'Correlaciones de MF11' });
  const correlations = panel.getByRole('region', { name: '¿Qué divisas se movieron juntas?' });
  await expect(panel).toContainText('Tu selección hasta el cursor: 18 sept 2026 – 14 dic 2026');
  await expect(correlations).toContainText('Tramo utilizado: 21 sept 2026 – 14 dic 2026');
  await expect(correlations).toContainText('Últimas 60 variaciones diarias · 61 sesiones (unos tres meses)');
  await expect(correlations).toContainText('Comparamos periodos con el mismo número de variaciones.');
  await expect(correlations).toContainText('El tramo se mueve con el cursor.');
  await expect(correlations).toContainText('solo abarca la parte más reciente del último año');
  await expect(table.getByRole('cell')).toHaveCount(121);
  await expect(table.getByRole('columnheader')).toHaveText(['ρ', 'EUR', 'USD', 'CHF', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK']);
  const usd = table.getByRole('row').filter({ hasText: 'USD' }).getByRole('cell');
  await expect(usd).toHaveText(['−0,18', '+1,00', '+0,08', '−0,28', '+0,34', '+0,93', '+0,36', '−0,44', '−0,51', '−0,67', '−0,40']);
  await expect(page).toHaveURL(link);
  await page.keyboard.press('Escape');
  await page.getByLabel('Divisa de origen').selectOption('JPY');
  await launch.press('Enter');
  await expect(usd.nth(6)).toHaveText('+0,36');
  const cursor = page.getByRole('slider');
  await page.keyboard.press('Escape');
  await cursor.press('ArrowLeft');
  await launch.press('Enter');
  await expect(correlations).toContainText('Tramo utilizado: 18 sept 2026 – 11 dic 2026');
  await expect(usd.nth(6)).toHaveText('+0,38');
  await page.keyboard.press('Escape');
  await cursor.press('ArrowLeft');
  await launch.press('Enter');
  await expect(table).toHaveCount(0);
  await expect(correlations).toContainText('Falta 1 variación diaria');
  await expect(correlations).not.toContainText('Tramo utilizado:');
  await page.keyboard.press('Escape');
  await cursor.press('Home');
  await launch.press('Enter');
  await expect(panel).toContainText('Faltan 60 variaciones diarias');
  await page.keyboard.press('Escape');
  await cursor.press('End');

  await page.setViewportSize({ width: 320, height: 660 });
  await page.getByRole('link', { name: 'English' }).click();
  await page.getByRole('button', { name: /MF11 analysis/ }).click();
  await expect(panel.getByRole('heading', { name: 'Which currencies moved together?' })).toBeVisible();
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(panel).toContainText('Your selection up to the cursor: 18 Sept 2026 – 14 Dec 2026');
  await expect(panel).toContainText('Period used: 21 Sept 2026 – 14 Dec 2026');
  await expect(panel).toContainText('Last 60 daily changes · 61 sessions (about three months)');
  await expect(panel).toContainText('The period moves with the cursor.');
  const mobileLink = page.url();
  const windows = panel.getByRole('group', { name: 'Daily changes' });
  const tops = await windows.getByRole('button').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  await windows.getByRole('button', { name: '120' }).click();
  await expect(panel).toContainText('59 more daily changes are needed to reach 120.');
  await expect(panel.getByRole('table', { name: /Correlations for/ })).toHaveCount(0);
  await windows.getByRole('button', { name: '252' }).click();
  await expect(panel).toContainText('191 more daily changes are needed to reach 252.');
  await expect(panel).not.toContainText('Period used:');
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await windows.getByRole('button', { name: '60' }).click();
  await panel.getByLabel('Correlation row').selectOption('USD');
  const row = panel.getByRole('table', { name: 'Correlations for USD' });
  await expect(row.getByRole('row').filter({ hasText: 'SEK' })).toContainText('−0.67');
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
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
