import { test, expect } from '@playwright/test';

test('crosses follow the cursor and select the ordered pair with the same range', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2014-01-02');
  await page.getByLabel('Hasta', { exact: true }).fill('2024-01-02');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  const toggle = page.getByRole('button', { name: 'Cruces', exact: true });
  await expect(toggle).toBeVisible();
  await toggle.click();
  const heat = page.getByRole('table', { name: /Matriz de cruces/ });
  await expect(heat.getByRole('button')).toHaveCount(110);
  const direct = heat.getByRole('button', { name: /^CHF frente a EUR/ });
  const reverse = heat.getByRole('button', { name: /^EUR frente a CHF/ });
  await expect(direct).toHaveText('+32,26');
  await expect(reverse).toHaveText('−24,39');
  await expect(heat.getByRole('row', { name: /^CHF / }).getByText('0,00', { exact: true })).toBeVisible();
  await direct.focus();
  await page.keyboard.press('ArrowUp');
  await expect(heat.getByRole('button', { name: /^USD frente a EUR/ })).toBeFocused();
  await reverse.click();
  await expect(page.getByTestId('rate')).toHaveText(/1 EUR = .+ CHF/);
  await expect(page.getByTestId('change')).toHaveText(/−24,39/);
  await expect(reverse).toHaveAttribute('aria-pressed', 'true');
  const cursor = page.getByRole('slider');
  await cursor.press('Home');
  await expect(heat.getByRole('button', { name: /: 0,00\s*%$/ })).toHaveCount(110);
  await cursor.press('End');
  await expect(reverse).toHaveText('−24,39');
  await page.reload();
  await expect(reverse).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Invertir par' }).click();
  await expect(direct).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/view=crosses&pair=CHF-EUR&base=2014-01-02&from=2014-01-02&to=2024-01-02&at=2024-01-02/);
  await page.goBack();
  await expect(reverse).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Clasificación', exact: true }).click();
  await expect(page.getByRole('table', { name: /Clasificación/ })).toBeVisible();
  await expect(page.getByTestId('change')).toHaveText(/−24,39/);
});

test('on a narrow screen all ten crosses in one row and the full matrix are reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/es/fx/');
  const toggle = page.getByRole('button', { name: 'Cruces', exact: true });
  await expect(toggle).toBeVisible();
  await toggle.click();
  const row = page.getByRole('table', { name: 'Cruces de CHF' });
  await expect(row.getByRole('button')).toHaveCount(10);
  await row.getByRole('button', { name: /CHF frente a JPY/ }).click();
  await expect(page.getByTestId('rate')).toHaveText(/1 CHF = .+ JPY/);
  await page.getByRole('button', { name: 'Matriz completa' }).click();
  const matrix = page.getByRole('table', { name: /Matriz de cruces/ });
  await expect(matrix.getByRole('button')).toHaveCount(110);
  // A partly hidden number could look positive with its minus sign under the row header.
  await matrix.evaluate(table => { table.parentElement!.scrollLeft = 119; });
  const rowUSD = matrix.getByRole('row', { name: /^USD / });
  const clipped = await rowUSD.evaluate(row => {
    const left = row.querySelector('th')!.getBoundingClientRect().right;
    const right = row.closest('table')!.parentElement!.getBoundingClientRect().right;
    return [...row.querySelectorAll('button')].filter(button => {
      const rect = button.getBoundingClientRect();
      return rect.left < left && rect.right > left || rect.left < right && rect.right > right;
    }).length;
  });
  expect(clipped).toBe(0);
  await matrix.getByRole('button', { name: /^NOK frente a SEK/ }).click();
  await expect(page.getByTestId('rate')).toHaveText(/1 NOK = .+ SEK/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Ver por fila' }).click();
  await expect(page.getByRole('table', { name: 'Cruces de NOK' })).toBeVisible();
});
