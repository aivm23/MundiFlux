import { expect, test } from '@playwright/test';

test('BIS months and both indices are independent of the daily comparison', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: '1M', exact: true }).click();
  await expect(page).toHaveURL(/base=/);
  const url = page.url();
  const cursor = page.getByRole('slider');
  const date = await cursor.inputValue();
  const launch = page.getByRole('button', { name: 'Tipos efectivos', exact: true });
  await expect(launch).toHaveAttribute('aria-haspopup', 'dialog');
  await launch.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Tipos de cambio efectivos del BIS' });
  await expect(dialog.getByRole('heading')).toBeFocused();
  const edit = dialog.getByRole('button', { name: /Elegir meses/ });
  await expect(edit).toContainText('nov 2025 – nov 2026');
  await expect(dialog.getByRole('rowheader')).toHaveCount(11);
  await expect(dialog.getByRole('columnheader')).toHaveText(['Divisa', /Nominal.*NEER/, /Real.*REER/]);
  await expect(dialog.getByRole('row', { name: /^EUR/ })).toContainText(/−3,10\s%.*−2,97\s%/);
  const original = await dialog.locator('tbody').innerText();
  await edit.press('Enter');
  const picker = page.getByRole('dialog', { name: 'Elegir meses', exact: true });
  const start = picker.getByLabel('Desde', { exact: true });
  const end = picker.getByLabel('Hasta', { exact: true });
  const apply = picker.getByRole('button', { name: 'Aplicar fechas' });
  await expect(start).toHaveValue('2025-11');
  await expect(end).toHaveValue('2026-11');
  for (const field of [start, end]) {
    await expect(field).toHaveAttribute('type', 'month');
    await expect(field).toHaveAttribute('min', '2005-04');
    await expect(field).toHaveAttribute('max', '2026-11');
  }
  await expect(picker.getByRole('group', { name: 'Día' })).toHaveCount(0);
  await start.fill('2026-11');
  await expect(apply).toBeDisabled();
  await end.fill('2025-11');
  await expect(apply).toBeDisabled();
  await expect(picker.getByRole('status')).toContainText('anterior');
  await start.fill('2005-03');
  await expect(apply).toBeDisabled();
  await picker.getByRole('button', { name: 'Cancelar' }).click();
  await expect(edit).toBeFocused();
  await expect(dialog.locator('tbody')).toHaveText(original, { useInnerText: true });

  await edit.press('Enter');
  await expect(start).toHaveValue('2025-11');
  await expect(end).toHaveValue('2026-11');
  await picker.getByRole('button', { name: '2026' }).press('Enter');
  const november = picker.getByRole('button', { name: 'Noviembre' });
  await expect(picker.getByRole('button', { name: 'Diciembre' })).toBeDisabled();
  await november.press('ArrowRight');
  await expect(november).toBeFocused();
  await november.press('ArrowLeft');
  await expect(start).toHaveValue('2026-11');
  await expect(picker.getByRole('button', { name: 'Octubre' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(picker.getByRole('status')).toHaveText('oct 2026 – nov 2026');
  await expect(dialog.locator('tbody')).toHaveText(original, { useInnerText: true });
  await apply.press('Enter');
  await expect(edit).toBeFocused();
  await expect(edit).toContainText('oct 2026 – nov 2026');
  const yen = dialog.getByRole('row', { name: /^JPY/ });
  await expect(yen.getByRole('cell')).toHaveText([
    /−0,22\s%.*69,25.*69,10/, /\+0,31\s%.*66,97.*67,18/
  ]);
  await expect(dialog.locator('time')).toHaveText('19 dic 2026');
  await expect(dialog.getByRole('link', { name: /BIS/ }).first()).toHaveAttribute('href', 'https://data.bis.org/topics/EER');
  await dialog.locator('summary').click();
  await expect(dialog.getByText(/pesos.*trien/i)).toBeVisible();
  await expect(dialog.getByText(/revisiones/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await expect(page).toHaveURL(url);
  await expect(cursor).toHaveValue(date);
});

test('Tab reaches the shared calendar for each end of the monthly interval', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Tipos efectivos', exact: true }).click();
  await page.getByRole('button', { name: /Elegir meses/ }).press('Enter');
  const picker = page.getByRole('dialog', { name: 'Elegir meses', exact: true });
  const start = picker.getByLabel('Desde', { exact: true });
  const end = picker.getByLabel('Hasta', { exact: true });
  const years = picker.getByRole('group', { name: 'Año', exact: true });
  await start.focus();

  for (const year of ['2025', '2026']) {
    // Native month fields can have more than one segment in the Tab order.
    for (let step = 0; step < 8 && !await years.locator(':focus').count(); step++) {
      await page.keyboard.press('Tab');
    }
    await expect(years.getByRole('button', { name: year })).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await expect(start).toHaveValue('2024-11');
    await expect(end).toHaveValue(year === '2025' ? '2026-11' : '2025-11');
    if (year === '2025') {
      await page.keyboard.press('Tab');
      await expect(picker.getByRole('button', { name: 'Noviembre' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(end).toBeFocused();
    }
  }
});

test('the full month and year fit the editor on a phone with 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 840 });
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Tipos efectivos', exact: true }).click();
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  await page.getByRole('button', { name: /Elegir meses/ }).click();
  const picker = page.getByRole('dialog', { name: 'Elegir meses', exact: true });
  const input = picker.getByLabel('Desde');
  await input.fill('2026-09');
  await page.evaluate(() => document.fonts.ready);
  // Native month fields can clip their year even when scrollWidth equals clientWidth.
  const fits = await input.evaluate(el => {
    const font = getComputedStyle(el);
    const context = document.createElement('canvas').getContext('2d')!;
    context.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
    return context.measureText('septiembre de 2026').width <= el.clientWidth;
  });
  expect(fits).toBe(true);
  await expect(picker.getByRole('status')).toHaveText('sept 2026 – nov 2026');
});

test('the English monthly comparison fits a phone even when the ECB archive is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.route('**/*.zip', route => route.abort());
  const external: string[] = [];
  await page.goto('/en/fx/');
  const origin = new URL(page.url()).origin;
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external.push(request.url()); });
  await expect(page.getByRole('alert')).toContainText('ECB archive');
  const launch = page.getByRole('button', { name: 'Effective exchange rates', exact: true });
  await expect(launch).toBeVisible();
  await launch.click();
  const dialog = page.getByRole('dialog', { name: 'BIS effective exchange rates' });
  const edit = dialog.getByRole('button', { name: /Choose months/ });
  await edit.click();
  const picker = page.getByRole('dialog', { name: 'Choose months', exact: true });
  await picker.getByRole('button', { name: '2005' }).click();
  await picker.getByRole('button', { name: 'Month', exact: true }).click();
  await expect(picker.getByRole('button', { name: 'Day', exact: true })).toHaveCount(0);
  await expect(picker.getByRole('button', { name: 'March' })).toBeDisabled();
  await picker.getByRole('button', { name: 'April' }).click();
  await expect(picker.getByLabel('From')).toHaveValue('2005-04');
  expect(await picker.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  const apply = picker.getByRole('button', { name: 'Apply dates' });
  await apply.click();
  await expect(edit).toBeFocused();
  await expect(dialog.getByRole('row', { name: /^EUR/ })).toContainText(/\+11\.77%.*−11\.34%/);
  await edit.click();
  const until = picker.getByLabel('To', { exact: true });
  await until.fill('2026-12');
  await expect(apply).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
  await edit.click();
  await expect(until).toHaveValue('2026-11');
  await until.focus();
  await picker.getByRole('button', { name: '2025' }).click();
  await expect(until).toHaveValue('2025-11');
  await apply.click();
  await expect(dialog.getByRole('row', { name: /^EUR/ })).toContainText(/95\.49.*110\.15.*113\.47.*103\.68/);
  await expect(dialog.locator('time')).toHaveText('19 Dec 2026');
  await expect(dialog.getByText(/relative consumer prices/)).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await dialog.getByRole('columnheader').first().evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const axes = await dialog.locator('td svg').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().width));
  expect(axes).toHaveLength(22);
  expect(Math.max(...axes) - Math.min(...axes)).toBeLessThan(0.1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.mouse.click(2, 2);
  await expect(dialog).not.toBeVisible();
  await expect(launch).toBeFocused();
  expect(external).toEqual([]);
});
