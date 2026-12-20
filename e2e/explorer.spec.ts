import { test, expect } from '@playwright/test';

test('the original is local and the pair, date and table follow the cursor', async ({ page }) => {
  const remote: string[] = [];
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:4173/')) remote.push(r.url()); });
  await page.goto('/');
  const cursor = page.getByRole('slider', { name: 'Sesión' });
  await expect(cursor).toBeVisible();
  const ranking = page.getByRole('table', { name: /^Clasificación del / });
  await expect(ranking.getByRole('row')).toHaveCount(12);
  await expect(ranking.getByRole('rowheader')).toHaveCount(11);
  await expect(page.getByRole('img', { name: 'MundiFlux' })).toBeVisible();
  const rate = page.getByTestId('rate');
  await expect(rate).toHaveText(/1 CHF = .+ EUR/);
  const plot = page.locator('.plot');
  await plot.hover({ position: { x: 40, y: 100 } });
  await expect(page.getByTestId('change')).toHaveText(/0,00/);
  await expect(page.locator('.reading')).toContainText('parten de 100');
  await plot.hover({ position: { x: 270, y: 100 } });
  const value = (await page.getByTestId('change').innerText()).match(/\d+,\d+/)![0];
  await expect(page.locator('.reading')).toContainText(value);
  await page.getByRole('button', { name: 'Invertir par' }).click();
  await expect(rate).toHaveText(/1 EUR = .+ CHF/);
  await page.getByLabel('Divisa de origen').selectOption('JPY');
  await expect(rate).toHaveText(/1 JPY = .+ CHF/);
  await page.getByRole('button', { name: '1A', exact: true }).click();
  await cursor.press('Home');
  await expect(page.getByTestId('change')).toHaveText(/0,00/);
  await expect(ranking.locator('tbody tr').first()).toContainText('0/10');
  await cursor.press('ArrowRight');
  const date = await cursor.getAttribute('aria-valuetext');
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  await expect(page.getByRole('table', { name: /Evolución/ })).toContainText(date!);
  expect(remote).toEqual([]);
});

test('the ranking preview contrasts with both shaded areas in either theme', async ({ page }) => {
  await page.goto('/es/fx/');
  const lines = page.locator('.plot path[stroke]');
  const theme = page.getByRole('button', { name: 'Cambiar tema' });
  for (const dark of [false, true]) {
    if ((await theme.getAttribute('aria-pressed') === 'true') !== dark) await theme.click();
    await expect(lines).toHaveCount(2);
    await page.locator('.ranks').getByRole('button', { name: /USD$/ }).focus();
    await expect(lines).toHaveCount(3);
    const contrast = await lines.first().evaluate(line => {
      // Composite the strongest stops in paint order, independent of the selected dates.
      const ctx = document.createElement('canvas').getContext('2d')!;
      function paint(color: string, opacity = 1) {
        ctx.globalAlpha = opacity;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, byte => byte / 255)
          .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      let background = paint(getComputedStyle(line.closest('.app')!).backgroundColor);
      for (const stop of line.closest('svg')!.querySelectorAll('linearGradient stop:first-child')) {
        const { stopColor, stopOpacity } = getComputedStyle(stop);
        background = paint(stopColor, Number(stopOpacity));
      }
      const stroke = paint(getComputedStyle(line).stroke);
      return (Math.max(background, stroke) + 0.05) / (Math.min(background, stroke) + 0.05);
    });
    expect.soft(contrast).toBeGreaterThanOrEqual(3);
    await theme.focus();
    await expect(lines).toHaveCount(2);
  }
});

test('a copied link restores the exact selection and rejects a different edition', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/es/fx/');
  await page.getByLabel('Divisa de destino').selectOption('USD');
  const cursor = page.getByRole('slider');
  await cursor.press('ArrowLeft');
  const rate = await page.getByTestId('rate').innerText();
  const value = await cursor.inputValue();
  await page.getByRole('button', { name: 'Compartir' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('pair=CHF-USD');
  const other = await context.newPage();
  await other.goto(link);
  await expect(other.getByTestId('rate')).toHaveText(rate);
  await expect(other.getByRole('slider')).toHaveValue(value);
  await other.goto(link.replace(/edition=[a-f0-9]+/, 'edition=otra'));
  await expect(other.getByRole('alert')).toContainText('edición');
  await expect(other.getByTestId('rate')).toHaveCount(0);
  await other.getByRole('button', { name: 'Abrir con datos actuales' }).click();
  await expect(other.getByTestId('rate')).toBeVisible();
});

test('choose a historical window, keep the cursor in it and return to it from a preset', async ({ page }) => {
  await page.goto('/es/fx/');
  const edit = page.getByRole('button', { name: 'Elegir fechas' });
  await expect(edit).toBeVisible();
  await edit.click();
  const start = page.getByLabel('Desde', { exact: true });
  const end = page.getByLabel('Hasta', { exact: true });
  const apply = page.getByRole('button', { name: 'Aplicar fechas' });
  await start.fill('2016-12-17');
  await end.fill('2016-12-18');
  await expect(apply).toBeDisabled();
  await expect(page.getByRole('dialog')).toContainText('dos sesiones distintas');
  await expect(page).not.toHaveURL(/#/);
  await start.fill('2014-01-02');
  await end.fill('2024-01-02');
  await apply.click();
  const cursor = page.getByRole('slider');
  await expect(cursor).toHaveAttribute('aria-valuetext', '2 ene 2024');
  await expect(page.getByTestId('change')).toHaveText(/\+32,26/);
  await expect(page.getByRole('button', { name: 'Sesión siguiente' })).toBeDisabled();
  await cursor.press('ArrowLeft');
  const at = await cursor.inputValue();
  await expect(page).toHaveURL(/to=2024-01-02&at=2023-12-29/);
  await page.reload();
  await expect(cursor).toHaveValue(at);
  await page.getByRole('button', { name: '1A', exact: true }).click();
  await expect(page.getByRole('button', { name: '1A', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(cursor).toHaveValue(at);
  await cursor.press('End');
  await expect(page.getByTestId('change')).toHaveText(/\+32,26/);
});

test('a two-session interval draws one segment per miniature, not artificial intermediate steps', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2015-01-14');
  await page.getByLabel('Hasta', { exact: true }).fill('2015-01-15');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  await expect(page.getByTestId('change')).toHaveText(/\+16,83/);
  const path = page.getByRole('row', { name: /CHF/ }).locator('.mini path');
  await expect(path).toHaveAttribute('d', /^M0,20L63,2$/);
});

test('jump from 2005 to 2022 without scrolling and choose either boundary', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Máx.', exact: true }).click();
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  const calendar = page.getByRole('dialog');
  const start = calendar.getByLabel('Desde', { exact: true });
  const finish = calendar.getByLabel('Hasta', { exact: true });
  const year = calendar.getByRole('button', { name: '2022', exact: true });
  await expect(start).toHaveValue('2005-04-01');
  await expect(year).toBeInViewport({ ratio: 1 });
  await year.click();
  await expect(start).toHaveValue('2022-04-01');
  await calendar.getByRole('button', { name: 'Febrero', exact: true }).click();
  await calendar.getByRole('button', { name: '28', exact: true }).click();
  await expect(start).toHaveValue('2022-02-28');
  await finish.focus();
  await calendar.getByRole('button', { name: '2024', exact: true }).click();
  await calendar.getByRole('button', { name: 'Febrero', exact: true }).click();
  await calendar.getByRole('button', { name: '29', exact: true }).click();
  await expect(finish).toHaveValue('2024-02-29');
  await finish.fill('20240-01-02');
  await expect(calendar.getByRole('button', { name: 'Aplicar fechas' })).toBeDisabled();
  await finish.fill('2024-02-29');
  await calendar.getByRole('button', { name: '2023', exact: true }).click();
  await expect(finish).toHaveValue('2023-02-28');
  await expect(start).toHaveValue('2022-02-28');
  await calendar.getByRole('button', { name: 'Aplicar fechas' }).click();
  await expect(page).toHaveURL(/base=2022-02-28&from=2022-02-28&to=2023-02-28&at=2023-02-28/);
});

test('the fast year grid fits a phone and dismissing it leaves the interval untouched', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Máx.', exact: true }).click();
  const before = page.url();
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  const year = page.getByRole('button', { name: '2022', exact: true });
  await expect(year).toBeInViewport({ ratio: 1 });
  await year.click();
  await expect(page.getByLabel('Desde', { exact: true })).toHaveValue('2022-04-01');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page).toHaveURL(before);
});

test.describe('dialog backdrop', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 820 } });

  test('only a press outside dismisses each dialog, without applying drafts or changing the comparison', async ({ page }) => {
    await page.goto('/es/fx/');
    await page.getByRole('button', { name: 'Máx.', exact: true }).click();
    await expect(page).toHaveURL(/base=2005-04-01/);
    const url = page.url();
    const dialog = page.getByRole('dialog');
    const dates = page.getByRole('button', { name: 'Elegir fechas' });
    const investment = page.getByRole('button', { name: /¿Cuánto recibiría en otra moneda al vender mi inversión/ });
    const reserves = page.getByRole('button', { name: /¿Cómo se reparten las reservas mundiales de divisas/ });
    for (const launch of [
      page.getByRole('button', { name: 'Metodología', exact: true }), dates,
      page.getByRole('button', { name: /Análisis de MF11/ }),
      page.getByRole('button', { name: 'Explorar', exact: true }), investment,
      page.getByRole('button', { name: /¿Qué cambia si guardas el efectivo/ }), reserves
    ]) {
      await launch.click();
      await expect(dialog).toBeVisible();
      if (launch === dates) await dialog.getByLabel('Desde', { exact: true }).fill('2022-04-01');
      if (launch === investment) await dialog.getByLabel('Inversión inicial en USD').fill('100');
      if (launch === reserves) await dialog.getByRole('radio').first().check();
      const box = await dialog.boundingBox();
      if (!box) throw new Error('Expected an open dialog');
      expect(box.x).toBeGreaterThan(2);
      await page.mouse.click(box.x + 5, box.y + box.height / 2);
      await expect(dialog).toBeVisible();
      await page.mouse.down();
      await page.mouse.move(2, 2);
      await page.mouse.up();
      await expect(dialog).toBeVisible();
      if (launch === reserves) await page.touchscreen.tap(2, 2);
      else await page.mouse.click(2, 2);
      await expect(dialog).not.toBeVisible();
      await expect(launch).toBeFocused();
      await expect(page).toHaveURL(url);
    }
    await dates.click();
    await expect(dialog.getByLabel('Desde', { exact: true })).toHaveValue('2005-04-01');
    await page.keyboard.press('Escape');
    await investment.click();
    await expect(dialog.getByLabel('Inversión inicial en USD')).toHaveValue('');
    await page.keyboard.press('Escape');
    await reserves.click();
    await expect(dialog.getByRole('radio').first()).toBeChecked();
  });
});

test('enlarged text keeps the header and all eleven rankings inside the page', async ({ page }) => {
  for (const lang of ['es', 'en']) {
    await page.goto(`/${lang}/fx/`);
    await expect(page.getByRole('slider')).toBeVisible();
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = '200%';
      await document.fonts.ready;
    });
    const wins = page.locator('.ranks tbody tr td:last-child');
    await expect(wins).toHaveCount(11);
    for (const width of [1280, 1011, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(page.locator('.ranks').getByRole('rowheader')).toHaveCount(11);
      await expect(page.locator('.ranks').getByRole('columnheader', { name: lang === 'es' ? 'Supera a' : 'Beats' })).toHaveCount(1);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${lang} ${width}`).toBe(width);
      expect.soft(await wins.evaluateAll(cells => cells.every(cell => {
        const rect = cell.getBoundingClientRect();
        return rect.width > 0 && rect.right <= innerWidth && cell.scrollWidth <= cell.clientWidth;
      })), `${lang} ${width}`).toBe(true);
    }
  }
});

test('narrow display keeps both series, theme and method reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/es/fx/');
  await expect(page.getByRole('slider')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Cambiar tema' }).click();
  await page.getByRole('button', { name: 'Metodología', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('MF11');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});
