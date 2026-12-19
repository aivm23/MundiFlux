import { expect, test } from '@playwright/test';

test('reserves use a separate quarter and support selection from the chart, list and keyboard', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: '1A', exact: true }).click();
  await expect(page).toHaveURL(/base=/);
  const url = page.url();
  const title = '¿Cómo se reparten las reservas mundiales de divisas?';
  const questions = page.getByRole('region', { name: '¿Qué quieres explorar?' });
  const launch = questions.getByRole('button').last();
  await expect(questions.getByRole('button')).toHaveCount(4);
  await expect(launch).toContainText(title);
  await expect(launch).toHaveAttribute('aria-haspopup', 'dialog');
  const columns = await questions.locator('.options > *').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().top));
  expect(columns).toHaveLength(4);
  expect(new Set(columns).size).toBe(1);
  await expect(page.getByRole('radiogroup', { name: title })).toHaveCount(0);
  await launch.press('Enter');
  const section = page.getByRole('dialog', { name: title });
  await expect(section.getByRole('heading', { name: title })).toBeFocused();
  await expect(section).toContainText('3T 2026');
  await expect(section).toContainText('13,06 billones de USD');
  await expect(section.locator('time')).toHaveText('18 dic 2026');
  const rows = section.getByRole('radio');
  await expect(rows).toHaveCount(9);
  await expect(section.locator('rect')).toHaveCount(9);
  await section.locator('rect').nth(1).click();
  await expect(section.getByRole('radio', { name: /EUR.*20,60 %/ })).toBeChecked();
  await rows.nth(1).press('ArrowDown');
  await expect(section.getByRole('radio', { name: /Otras monedas.*5,69 %/ })).toBeChecked();
  await rows.last().check();
  await expect(section.getByRole('radio', { name: /CHF.*0,24 %/ })).toBeChecked();
  await expect(page).toHaveURL(url);
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await expect(page).toHaveURL(url);
  await page.getByRole('button', { name: '1M', exact: true }).click();
  await launch.click();
  await expect(rows.last()).toBeChecked();
  await expect(section).toContainText('3T 2026');
  await section.getByText('Cómo interpretar las cuotas').click();
  await expect(section.getByText(/10,89\s%.*99,99\s%/)).toBeVisible();
  await section.getByRole('button', { name: 'Cerrar' }).click();
  await expect(launch).toBeFocused();
});

test('the static English page exposes all nine official shares and their terms on a phone without JS', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL, viewport: { width: 320, height: 720 } });
  await page.goto('/en/fx/');
  const section = page.getByRole('region', { name: 'How are global foreign exchange reserves distributed?' });
  await expect(section).toContainText('Q3 2026');
  await expect(section).toContainText('USD 13.06 trillion');
  await expect(section.locator('time')).toHaveText('18 Dec 2026');
  const rows = section.getByRole('radio');
  await expect(rows).toHaveCount(9);
  const shares = ['56.33%', '20.60%', '5.69%', '5.50%', '4.67%', '2.51%', '2.39%', '2.06%', '0.24%'];
  for (const [i, share] of shares.entries()) {
    await expect(rows.nth(i)).toHaveAccessibleName(new RegExp(share.replace('.', '[.]') + '$'));
  }
  const largest = section.locator('rect').first();
  const area = await largest.evaluate(rect => {
    const tile = rect.getBoundingClientRect();
    const box = rect.closest('svg')!.getBoundingClientRect();
    return 100 * tile.width * tile.height / (box.width * box.height);
  });
  expect(Math.abs(area - 56.3319969177246)).toBeLessThan(0.001);
  await largest.click();
  await expect(rows.first()).toBeChecked();
  await expect(section.getByRole('link', { name: /International Monetary Fund/ })).toHaveAttribute('href', 'https://data.imf.org/en/datasets/IMF.STA%3ACOFER');
  await expect(section.getByRole('link', { name: /terms/i })).toHaveAttribute('href', 'https://www.imf.org/en/about/copyright-and-terms');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.close();
});
