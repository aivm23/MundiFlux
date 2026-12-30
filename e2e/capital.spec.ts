import { expect, test } from '@playwright/test';
import { chooseObservation } from './observation.ts';

test('the toolbar separates Capital from FX and keeps the theme and local language', async ({ page }) => {
  await page.goto('/es/fx/');
  const nav = page.getByRole('navigation');
  await expect(nav.locator('a[aria-current=page]')).toHaveText('Divisas');
  await expect(nav.getByRole('link', { name: 'Capital' })).toHaveAttribute('href', '/es/capital/');
  await expect(page.getByRole('button', { name: 'Compartir' })).toBeEnabled();
  await page.getByRole('button', { name: 'Cambiar tema' }).click();
  await nav.getByRole('link', { name: 'Capital' }).click();
  await expect(page).toHaveURL('/es/capital/');
  await expect(nav.locator('a[aria-current=page]')).toHaveText('Capital');
  await expect(page.getByRole('button', { name: 'Compartir' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cambiar tema' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Metodología' }).click();
  await expect(page.getByRole('dialog')).toContainText('febrero de 2023');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL('/en/capital/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await nav.getByRole('link', { name: 'Currencies' }).click();
  await expect(page).toHaveURL('/en/fx/');
  await expect(page.getByRole('button', { name: 'Share' })).toBeEnabled();
  await expect(nav.locator('a[aria-current=page]')).toHaveText('Currencies');
});

test('the static example links a month and instrument to the gross trades and signed net', async ({ page }) => {
  await page.goto('/es/capital/');
  await expect(page.getByText('Ejemplo sintético')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Contraparte TIC' })).toHaveCount(0);
  const slider = page.getByRole('slider');
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', /ene.*2025/);
  await page.getByRole('button', { name: 'Acciones', exact: true }).click();
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  const first = page.getByRole('table').getByRole('row').filter({ hasText: /ene.*2025/ });
  await expect(first.getByRole('cell')).toHaveText(['500', '620', '−120']);
  await page.getByRole('button', { name: 'Gráfico', exact: true }).click();
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', /feb.*2025/);
  await expect(page.locator('.quote')).toContainText('+180');
});

test('compares both gross amounts and net for the active instrument in chronological order', async ({ page }) => {
  await page.goto('/es/capital/');
  const open = page.getByRole('button', { name: /^Mes de comparación:/ });
  const comparison = page.getByRole('region', { name: 'Comparación de meses' });
  const slider = page.getByRole('slider', { name: 'Mes' });
  const figures = (trade: string) => comparison.locator(`[data-trade="${trade}"] [data-value]`);
  await expect(open).toHaveText('Sin comparación');
  await expect(comparison.locator('[data-value]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gráfico', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await chooseObservation(open, '2025-01');
  await expect(slider).toHaveAttribute('aria-valuetext', /dic.*2025/);
  await expect(comparison).toContainText('Total exterior');
  await expect(comparison).toContainText('Total de valores a largo plazo');
  await expect(comparison).toContainText('Millones de USD');
  await expect(comparison.locator('time')).toHaveText([/ene.*2025/, /dic.*2025/]);
  await expect(figures('purchases')).toHaveText(['1530', '1785', '+255']);
  await expect(figures('sales')).toHaveText(['1525', '1600', '+75']);
  await expect(figures('net')).toHaveText(['+5', '+185', '+180']);

  await page.getByRole('button', { name: 'Acciones', exact: true }).click();
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  await expect(page.getByRole('table')).toHaveCount(1);
  await expect(comparison).toContainText('Acciones');
  const equities = async () => {
    await expect(figures('purchases')).toHaveText(['500', '680', '+180']);
    await expect(figures('sales')).toHaveText(['620', '560', '−60']);
    await expect(figures('net')).toHaveText(['−120', '+120', '+240']);
  };
  await equities();
  await slider.press('Home');
  await chooseObservation(open, '2025-12');
  await expect(comparison.locator('time')).toHaveText([/ene.*2025/, /dic.*2025/]);
  await equities();
  await comparison.getByRole('button', { name: 'Quitar comparación' }).press('Enter');
  await expect(open).toBeFocused();
  await expect(open).toHaveText('Sin comparación');
  await expect(comparison.locator('[data-value]')).toHaveCount(0);
  await expect(slider).toHaveAttribute('aria-valuetext', /ene.*2025.*−120/);
});

test('keeps the comparison month by date within the visible range and clears it outside', async ({ page }) => {
  await page.goto('/es/capital/');
  const open = page.getByRole('button', { name: /^Mes de comparación:/ });
  const comparison = page.getByRole('region', { name: 'Comparación de meses' });
  const sixMonths = page.getByRole('button', { name: '6M', exact: true });
  const fullRange = page.getByRole('button', { name: 'Máx.', exact: true });
  await chooseObservation(open, '2025-11');
  await sixMonths.click();
  await expect(open).toHaveText(/nov.*2025/);
  await expect(comparison.locator('time').first()).toHaveAttribute('datetime', '2025-11');
  await expect(comparison.locator('[data-trade="net"] [data-value="earlier"]')).toHaveText('+275');

  await open.press('Enter');
  const picker = page.getByRole('dialog', { name: 'Elegir mes' });
  const input = picker.getByLabel('Mes de comparación', { exact: true });
  await expect(input).toHaveAttribute('min', '2025-07');
  await expect(input).toHaveAttribute('max', '2025-12');
  await input.fill('2025-06');
  await expect(picker.getByRole('button', { name: 'Aplicar fecha' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(open).toHaveText(/nov.*2025/);

  await fullRange.click();
  await chooseObservation(open, '2025-01');
  await sixMonths.click();
  await expect(open).toHaveText('Sin comparación');
  await expect(comparison.locator('[data-value]')).toHaveCount(0);
  await expect(comparison.getByRole('button', { name: 'Quitar comparación' })).toHaveCount(0);
  await fullRange.click();
  await expect(open).toHaveText('Sin comparación');
});

test('English comparison figures reflow at 320 px with 200% text in the dark theme', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/en/capital/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.getByRole('button', { name: 'Change theme' }).click();
  const open = page.getByRole('button', { name: /^Comparison month:/ });
  const comparison = page.getByRole('region', { name: 'Monthly comparison' });
  await expect(open).toHaveText('No comparison');
  await chooseObservation(open, '2025-04');
  await expect(comparison.getByText(/All long-term securities.*USD millions/)).toBeVisible();
  expect(await comparison.evaluate(region => region.scrollWidth - region.clientWidth)).toBe(0);
  const slider = page.getByRole('slider', { name: 'Month' });
  await slider.press('Home');
  await slider.press('ArrowRight');
  await page.getByRole('button', { name: 'Equities', exact: true }).click();
  await expect(comparison).toContainText('Foreign aggregate');
  await expect(comparison).toContainText('USD millions');
  await expect(comparison.locator('time')).toHaveText(['Feb 2025', 'Apr 2025']);
  const values = comparison.locator('[data-value]:visible');
  await expect(values).toHaveText(['650', '540', '−110', '470', '630', '+160', '+180', '−90', '−270']);
  expect(await comparison.evaluate(region => region.scrollWidth - region.clientWidth)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await comparison.getByRole('button', { name: 'Remove comparison' }).press('Enter');
  await expect(open).toBeFocused();
  await expect(open).toHaveCSS('outline-width', '2px');
});

test('both tabs and the monthly table work without scripting at 320 px', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 680 } });
  for (const lang of ['es', 'en']) {
    await page.goto(`/${lang}/fx/`);
    await page.getByRole('navigation').getByText('Capital').click();
    await expect(page).toHaveURL(`/${lang}/capital/`);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `/${lang}/capital/`);
    await expect(page.locator('link[rel=alternate]')).toHaveCount(2);
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(13);
    await expect(page.getByRole('region', { name: /^(Comparación de meses|Monthly comparison)$/ })).toHaveCount(0);
    await expect(page.getByRole('combobox', { name: lang === 'es' ? 'Contraparte TIC' : 'TIC counterparty' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /TIC/ })).toHaveAttribute('href', /home.treasury.gov/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.getByRole('navigation').getByText(lang === 'es' ? 'Divisas' : 'Currencies').click();
    await expect(page).toHaveURL(`/${lang}/fx/`);
  }
  await page.close();
});
