import { expect, test } from '@playwright/test';
import { chooseObservation } from './observation.ts';
import balances from '../src/lib/markets/balances.json' with { type: 'json' };
import portfolio from '../src/lib/markets/portfolio.json' with { type: 'json' };
import treasury from '../src/lib/markets/treasury.json' with { type: 'json' };
import type { TreasuryData } from '../src/lib/treasuryData.ts';

const { curves }: TreasuryData = JSON.parse(treasury.data);
const month = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

test('the Treasury calendar rejects absent dates and keeps the comparison optional', async ({ page }) => {
  await page.goto('/es/liquidity/');
  const open = page.getByRole('button', { name: /^Fecha de comparación:/ });
  await expect(page.locator('select')).toHaveCount(0);
  await expect(open).toHaveText('Sin comparación');
  await open.click();
  const picker = page.getByRole('dialog', { name: 'Elegir fecha' });
  const input = picker.getByLabel('Fecha de comparación', { exact: true });
  const apply = picker.getByRole('button', { name: 'Aplicar fecha' });
  await expect(input).toHaveAttribute('min', '2026-01-02');
  await expect(input).toHaveAttribute('max', treasury.through);
  await input.fill('2026-12-06');
  await expect(apply).toBeDisabled();
  await expect(picker.getByRole('status')).toContainText('Sin datos');
  await input.fill('2026-12-01');
  await apply.click();
  await expect(open).toHaveText('1 dic 2026');
  await expect(open).toBeFocused();
  await expect(page.locator('.plot polyline')).toHaveCount(2);
  await open.click();
  await input.fill('2026-01-02');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(open).toHaveText('1 dic 2026');
  await page.getByRole('button', { name: 'Quitar comparación' }).press('Enter');
  await expect(open).toBeFocused();
  await expect(open).toHaveText('Sin comparación');
  await expect(page.locator('.plot polyline')).toHaveCount(1);
});

test('the portfolio month editor selects only a closing month and keeps a complete trailing period', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/en/capital/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.getByRole('button', { name: 'Euro area portfolio flows', exact: true }).click();
  await page.getByRole('combobox', { name: 'Period' }).selectOption('year');
  const open = page.getByRole('button', { name: /^Ending month:/ });
  await expect(page.getByRole('dialog').locator('select')).toHaveCount(1); // Period only.
  await expect(open).toHaveText(month.format(new Date(portfolio.through)));
  await open.click();
  const picker = page.getByRole('dialog', { name: 'Choose month', exact: true });
  await expect(picker.locator('input')).toHaveCount(1);
  expect(await picker.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await picker.getByRole('button', { name: '2000', exact: true }).click();
  await picker.getByRole('button', { name: 'Month', exact: true }).click();
  await picker.getByRole('button', { name: 'March', exact: true }).click();
  await expect(picker.getByLabel('Ending month', { exact: true })).toHaveValue('2000-03');
  await picker.getByRole('button', { name: 'Apply date' }).click();
  await expect(open).toBeFocused();
  await expect(page.getByRole('dialog').getByRole('table')).toHaveAccessibleName('Apr 1999 – Mar 2000 EUR millions');
});

test('the bank calendar changes only the selected published balance and returns to the reading', async ({ page }) => {
  await page.goto('/en/liquidity/');
  await page.getByRole('button', { name: 'Bank liquidity', exact: true }).click();
  const bank = page.getByRole('dialog', { name: 'Bank liquidity', exact: true });
  const open = bank.getByRole('button', { name: /^Session:/ });
  await expect(bank.locator('select')).toHaveCount(0);
  await expect(open).toHaveText(date.format(new Date(balances.through)));
  await open.click();
  const picker = page.getByRole('dialog', { name: 'Choose date' });
  await picker.getByLabel('Session', { exact: true }).fill('2026-02-24');
  await picker.getByRole('button', { name: 'Apply date' }).click();
  await expect(open).toBeFocused();
  await expect(open).toHaveText('24 Feb 2026');
  const rows: { date: string; excessLiquidity: number }[] = JSON.parse(balances.data);
  const observation = rows.find(row => row.date === '2026-02-24')!;
  await expect(bank.getByRole('row', { name: /Published excess liquidity/ }).getByRole('cell'))
    .toHaveText(observation.excessLiquidity.toLocaleString('en-GB'));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Comparison date:/ })).toHaveText('No comparison');
});

test('maturities keep both yields and their change in view with 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/es/liquidity/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await chooseObservation(page.getByRole('button', { name: /^Fecha de comparación:/ }), '2026-12-01');
  const table = page.getByRole('table');
  const row = table.getByRole('row').filter({ has: page.getByRole('button', { name: '10 años', exact: true }) });
  const current = curves.at(-1)!.bp[11];
  const compared = curves.find(session => session.date === '2026-12-01')!.bp[11];
  const yieldText = (bp: number) => (bp / 10000).toLocaleString('es-ES', { style: 'percent', minimumFractionDigits: 2 });
  const yields = row.locator('td:nth-child(3)');
  await expect(yields).toContainText(yieldText(current));
  await expect(yields.locator('.compared')).toContainText(yieldText(compared));
  await expect(row.getByRole('cell').last()).toHaveText(
    (current - compared).toLocaleString('es-ES', { signDisplay: 'exceptZero' }).replace('-', '−'));
  expect(await table.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
