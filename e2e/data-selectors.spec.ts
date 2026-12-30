import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const edition: { through: string; data: string } = JSON.parse(
  readFileSync(new URL('../src/lib/markets/futures.json', import.meta.url), 'utf8')
);
const rows: { date: string; currency: string; openInterest: number }[] = JSON.parse(edition.data);
const earliest = rows.map(row => row.date).sort()[0];
const latestYen = rows.find(row => row.date === edition.through && row.currency === 'JPY')!;
const spanishDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

test('the futures picker shares the FX currency presentation but offers only the seven contracts', async ({ page }) => {
  await page.goto('/es/fx/');
  const fx = page.getByRole('combobox', { name: 'Divisa de origen' });
  await expect(fx.locator('option')).toHaveCount(11);
  await fx.selectOption('JPY');
  await expect(fx).toHaveValue('JPY');
  await expect(page.locator('.pickers .picker').first()).toContainText('JPY');

  await page.goto('/es/capital/');
  await page.getByRole('button', { name: 'Futuros de divisas', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Futuros de divisas' });
  const currency = dialog.getByRole('combobox', { name: 'Divisa', exact: true });
  await expect(currency.locator('option')).toHaveCount(7);
  await expect(currency.locator('option[value="USD"]')).toHaveCount(0);
  const picker = dialog.locator('.picker').filter({ has: page.getByRole('combobox', { name: 'Divisa', exact: true }) });
  await expect(picker.locator(':scope > svg')).toHaveCount(2);
  await currency.selectOption('JPY');
  await expect(picker.locator('b').first()).toHaveText('JPY');
  await expect(dialog).toContainText(`Interés abierto: ${latestYen.openInterest.toLocaleString('es-ES')} contratos`);
  await currency.focus();
  await expect(picker).toHaveCSS('outline-style', 'solid');
});

test('the portfolio period and report date keep their full localized selection in the shared picker', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/es/capital/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  for (const [title, label, value, display] of [
    ['Cartera de la eurozona', 'Periodo', 'year', 'Últimos 12 meses'],
    ['Futuros de divisas', 'Fecha de corte', earliest, spanishDate.format(new Date(earliest))]
  ]) {
    await page.getByRole('button', { name: title, exact: true }).click();
    const dialog = page.getByRole('dialog');
    const select = dialog.getByRole('combobox', { name: label });
    await select.selectOption(value);
    const picker = dialog.locator('.picker').filter({ has: page.getByRole('combobox', { name: label }) });
    const selected = picker.locator('> [aria-hidden="true"]:not(svg)');
    await expect(selected).toHaveText(display);
    expect(await selected.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
  }
});
