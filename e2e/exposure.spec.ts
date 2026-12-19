import { expect, test } from '@playwright/test';

test('the illustrative 60/40 comparison isolates the effect of holding cash in EUR or CHF', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/es/fx/');
  await expect(page.getByRole('slider')).toBeVisible();
  const example = page.getByRole('dialog', { name: '¿Qué cambia si guardas el efectivo en francos?' });
  const question = page.getByRole('button', { name: /¿Qué cambia si guardas el efectivo en francos/ });
  await expect(question).toHaveAttribute('aria-haspopup', 'dialog');
  await question.focus();
  const url = page.url();
  const scroll = await page.evaluate(() => window.scrollY);
  await expect(example).toHaveCount(0);
  await question.press('Enter');
  await expect(example.getByRole('heading')).toBeFocused();
  expect(await example.evaluate(el => el.matches(':modal') && el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(example).toContainText('Ejemplo ilustrativo · Cartera 60/40');
  await expect(example).toContainText('De 100 €, inviertes 60 € en un activo en dólares y guardas 40 € en efectivo.');
  await expect(example).toContainText('El activo sube un 10 % en dólares, pero el dólar cae un 20 % frente al euro.');
  await expect(example).toContainText('−12,00 %');
  await expect(example).toContainText('75 USD: +25,00 % desde los 60 USD iniciales, no desde los 66 USD actuales.');
  await expect(example).toContainText('44 CHF pasan de valer 40 € a 50 €');
  const table = example.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(5);
  await expect(table.getByRole('columnheader')).toHaveText(['Efectivo', 'EUR', 'CHF']);
  await expect(table.getByRole('rowheader')).toHaveText(['Activo', 'Divisas', 'Rentabilidad', 'Valor final']);
  await expect(table.getByRole('cell')).toHaveText([
    '+6,0 pp', '+6,0 pp', '−13,2 pp', '−3,2 pp', '−7,2 %', '+2,8 %', '92,80 €', '102,80 €'
  ]);
  expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.keyboard.press('Escape');
  await expect(example).toHaveCount(0);
  await expect(question).toBeFocused();
  await expect(page).toHaveURL(url);
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  await page.getByRole('link', { name: 'English' }).click();
  await page.getByRole('button', { name: /What if you hold your cash in Swiss francs/ }).click();
  const english = page.getByRole('dialog', { name: 'What if you hold your cash in Swiss francs?' });
  await expect(english).toContainText('Illustrative example · 60/40 portfolio');
  await expect(english).toContainText('Of €100, you invest €60 in a dollar asset and keep €40 in cash.');
  await expect(english).toContainText('The asset gains 10% in dollars, but the dollar falls 20% against the euro.');
  await expect(english).toContainText('−12.00%');
  await expect(english).toContainText('75 USD: +25.00% from the initial 60 USD, not from the current 66 USD.');
  await expect(english).toContainText('the value of 44 CHF rises from €40 to €50');
  await expect(english.getByRole('columnheader')).toHaveText(['Cash', 'EUR', 'CHF']);
  await expect(english.getByRole('rowheader')).toHaveText(['Asset', 'Currencies', 'Return', 'Final value']);
  await expect(english.getByRole('cell')).toHaveText([
    '+6.0 pp', '+6.0 pp', '−13.2 pp', '−3.2 pp', '−7.2%', '+2.8%', '€92.80', '€102.80'
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await english.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: /What if you hold/ })).toBeFocused();
});
