import { expect, test } from '@playwright/test';

test('the illustrative 60/40 comparison isolates the effect of holding cash in EUR or CHF', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/es/fx/');
  await expect(page.getByRole('slider')).toBeVisible();
  const example = page.getByRole('region', { name: '¿Qué cambia si guardas el efectivo en francos?' });
  await expect(example).toContainText('Ejemplo ilustrativo');
  await expect(example).toContainText('−12,00 %');
  await expect(example).toContainText('+25,00 %');
  await expect(example).toContainText('44 CHF');
  const table = example.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(5);
  await expect(table.getByRole('columnheader')).toHaveText(['Efectivo', 'EUR', 'CHF']);
  await expect(table.getByRole('rowheader')).toHaveText(['Activo', 'Divisas', 'Rentabilidad', 'Valor final']);
  await expect(table.getByRole('cell')).toHaveText([
    '+6,0 pp', '+6,0 pp', '−13,2 pp', '−3,2 pp', '−7,2 %', '+2,8 %', '92,80 €', '102,80 €'
  ]);
  expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole('link', { name: 'English' }).click();
  const english = page.getByRole('region', { name: 'What if you hold your cash in Swiss francs?' });
  await expect(english).toContainText('Illustrative example');
  await expect(english).toContainText('−12.00%');
  await expect(english).toContainText('+25.00%');
  await expect(english).toContainText('44 CHF');
  await expect(english.getByRole('columnheader')).toHaveText(['Cash', 'EUR', 'CHF']);
  await expect(english.getByRole('rowheader')).toHaveText(['Asset', 'Currencies', 'Return', 'Final value']);
  await expect(english.getByRole('cell')).toHaveText([
    '+6.0 pp', '+6.0 pp', '−13.2 pp', '−3.2 pp', '−7.2%', '+2.8%', '€92.80', '€102.80'
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
