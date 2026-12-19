import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, lang: 'es' | 'en') {
  await page.clock.install({ time: new Date('2026-05-04T10:00Z') });
  await page.goto(`/${lang}/fx/`);
  await expect(page.getByRole('slider')).toBeVisible();
  await page.clock.pauseAt(new Date('2026-05-04T10:01Z'));
}

test('the same button cycles 1×, 2×, 4×, 8× and 16× without skipping sessions or committing a speed change', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await open(page, 'en');
  await page.getByRole('button', { name: 'Max', exact: true }).click();
  const slider = page.getByRole('slider');
  await slider.press('Home');
  const base = Number(await slider.inputValue());
  const url = page.url();
  const button = page.getByRole('button', { name: 'Play', exact: true });
  await button.press('Enter');
  let position = base;
  for (const speed of [1, 2, 4, 8, 16, 1]) {
    if (position !== base) await page.keyboard.press('Space');
    const control = page.getByRole('button', { name: new RegExp('Speed ' + speed + '×') });
    await expect(control).toBeFocused();
    await expect(control).toHaveText(speed + '×');
    let elapsed = 0;
    for (let step = 1; step <= speed; step++) {
      const deadline = Math.ceil(step * 1000 / speed);
      await page.clock.runFor(deadline - elapsed - 1);
      await expect(slider).toHaveValue(String(position));
      await page.clock.runFor(1);
      position++;
      await expect(slider).toHaveValue(String(position));
      elapsed = deadline;
    }
    await expect(page).toHaveURL(url);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Pause', exact: true }).press('Enter');
  await expect(button).toBeFocused();
  await page.clock.runFor(2000);
  await expect(slider).toHaveValue(String(base + 32));
  await page.goBack();
  await expect(slider).toHaveValue(String(base));
});

test('playback keeps the start, expands the time axis and fits the values already drawn', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await open(page, 'es');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const plot = page.locator('.plot svg');
  const start = plot.locator('text[text-anchor="start"]');
  const end = plot.locator('text[text-anchor="end"]');
  const prices = plot.locator('text[x="0"]');
  const slider = page.getByRole('slider');

  // Compare against the same first 17 sessions selected by hand.
  await button('Elegir fechas').click();
  await page.getByLabel('Desde', { exact: true }).fill('2005-04-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2005-04-25');
  await button('Aplicar fechas').click();
  await expect(end).toHaveText('25 abr');
  const april = await prices.allTextContents();
  await button('Máx.').click();
  await slider.press('Home');
  await expect(page).toHaveURL(/at=2005-04-01/);
  const full = page.url();
  const last = await slider.getAttribute('max');
  const lastLabel = await end.textContent();

  await button('Reproducir').press('Enter');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Space');
  await expect(start).toHaveText('1 abr');
  await expect(end).toHaveText('5 abr');
  await expect(prices).toHaveText(['100']);
  await page.clock.runFor(1000);
  await expect(slider).toHaveAttribute('aria-valuetext', '25 abr 2005');
  await expect(start).toHaveText('1 abr');
  await expect(end).toHaveText('27 abr');
  await expect(prices).toHaveText(april);
  await expect(slider).toHaveAttribute('max', last!);
  await expect(page).toHaveURL(full);

  await button('Pausar').press('Enter');
  await expect(page).toHaveURL(/at=2005-04-25/);
  const left = Number(await start.getAttribute('x'));
  const right = Number(await end.getAttribute('x'));
  const cursor = Number(await plot.locator('circle').getAttribute('cx'));
  expect((cursor - left) / (right - left)).toBeCloseTo(16 / 18);
  await plot.hover({ position: { x: (left + right) / 2, y: 45 } });
  await expect(plot.locator('.cursor-date')).toHaveText('14 abr 2005');
  await expect(end).toHaveText('27 abr');
  await expect(prices).toHaveText(april);
  await button('Reproducir').press('Enter');
  await page.clock.runFor(1000);
  await expect(start).toHaveText('1 abr');
  await expect(end).toHaveText('28 abr');
  await slider.press('End');
  await expect(end).toHaveText(lastLabel!);
});

test('a manual interval keeps its month labels when playback is off', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'es');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2005-04-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2005-07-29');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  const plot = page.locator('.plot svg');
  await expect(plot.locator('text[text-anchor="start"]')).toHaveText('abr 05');
  await expect(plot.locator('text[text-anchor="end"]')).toHaveText('jul 05');
});

test('the growing axis keeps distinct labels across months and years', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'en');
  await page.getByRole('button', { name: 'Max', exact: true }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).press('Enter');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Space');
  const dates = page.locator('.plot svg text[text-anchor]:not(.cursor-date)');
  let elapsed = 0;
  for (const steps of [55, 640]) {
    const deadline = Math.ceil(steps * 1000 / 16);
    await page.clock.runFor(deadline - elapsed);
    const labels = await dates.allTextContents();
    expect(labels.length).toBeGreaterThan(2);
    expect(new Set(labels).size).toBe(labels.length);
    elapsed = deadline;
  }
});

test('the visible strokes and fills end at the current frame, including while paused', async ({ page }) => {
  await open(page, 'es');
  const plot = page.locator('.plot svg');
  const play = page.getByRole('button', { name: 'Reproducir', exact: true });
  const edges = () => plot.evaluate(svg => {
    const cursor = svg.querySelector('circle')!.cx.baseVal.value;
    const paths = Array.from(svg.querySelectorAll('path'));
    const ends = paths.map(path => {
      const clip = path.closest('[clip-path]')?.getAttribute('clip-path');
      const id = clip?.match(/^url\(#(.+)\)$/)?.[1];
      const box = id && svg.querySelector<SVGRectElement>('#' + id + ' rect');
      return box ? box.x.baseVal.value + box.width.baseVal.value : null;
    });
    return { cursor, ends };
  });
  const full = await edges();
  expect(full.ends).toEqual([null, null, null, null]);
  await play.press('Enter');
  const start = await edges();
  expect(start.ends).toEqual(Array(4).fill(start.cursor));
  await page.clock.runFor(1000);
  const middle = await edges();
  expect(middle.cursor).toBeGreaterThan(start.cursor);
  expect(middle.cursor).toBeLessThan(full.cursor);
  for (const end of middle.ends) expect(end).toBeCloseTo(middle.cursor, 3);
  await page.getByRole('button', { name: 'Pausar', exact: true }).press('Enter');
  await expect(play).toBeFocused();
  await page.clock.runFor(2000);
  expect(await edges()).toEqual(middle);
  await play.press('Enter');
  await page.getByRole('button', { name: 'Comparar JPY', exact: true }).focus();
  await page.clock.runFor(1000);
  const highlighted = await edges();
  expect(highlighted.cursor).toBeGreaterThan(middle.cursor);
  expect(highlighted.ends).toHaveLength(5);
  for (const end of highlighted.ends) expect(end).toBeCloseTo(highlighted.cursor, 3);
  await page.getByRole('slider').press('End');
  expect(await edges()).toEqual(full);
});

test('play advances by observations, keeps rows still and commits only on pause or finish', async ({ page }) => {
  await open(page, 'es');
  await page.getByRole('button', { name: 'Elegir fechas' }).click();
  await page.getByLabel('Desde', { exact: true }).fill('2026-04-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-04-08');
  await page.getByRole('button', { name: 'Aplicar fechas' }).click();
  await expect(page).toHaveURL(/at=2026-04-08/);
  const start = page.url();
  const cursor = page.getByRole('slider');
  const play = page.getByRole('button', { name: 'Reproducir', exact: true });
  const pause = page.getByRole('button', { name: 'Pausar', exact: true });
  const ranks = page.locator('.ranks').getByRole('rowheader');
  const order = await ranks.allTextContents();
  const analysis = page.getByRole('button', { name: /Análisis de MF11/ });
  await analysis.press('Enter');
  const daily = page.getByRole('table', { name: 'Volatilidad diaria frente a MF11' });
  await expect(daily.getByRole('rowheader').first()).toHaveText('SEK');
  await page.keyboard.press('Escape');
  await page.clock.runFor(2000);
  await expect(cursor).toHaveAttribute('aria-valuetext', '8 abr 2026');
  await expect(play).toBeVisible();
  await play.press('Space');
  await expect(page.getByRole('button', { name: 'Velocidad 1×. Cambiar a 2×' })).toBeFocused();
  await expect(pause).toBeVisible();
  await expect(page.getByTestId('change')).toHaveText('0,00 %');
  await expect(page.locator('.reading')).toHaveAttribute('aria-live', 'off');
  await page.clock.runFor(1000);
  await expect(page.locator('.cursor-date')).toHaveText('2 abr 2026');
  await page.locator('.plot svg').dispatchEvent('pointermove');
  await page.locator('.plot svg').dispatchEvent('pointerleave');
  await expect(cursor).toHaveAttribute('aria-valuetext', '2 abr 2026');
  await page.getByRole('button', { name: 'Tabla', exact: true }).press('Enter');
  const latest = page.getByRole('table', { name: /Evolución/ }).getByRole('rowheader').first();
  await expect(latest).toHaveText('2 abr 2026');
  await expect(page).toHaveURL(start);
  await analysis.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('1 abr 2026 – 2 abr 2026');
  await page.clock.runFor(1000);
  await expect(page.getByRole('dialog')).toContainText('1 abr 2026 – 7 abr 2026');
  await expect(daily.getByRole('rowheader').first()).toHaveText('SEK');
  await expect(daily.getByRole('row').filter({ hasText: 'AUD' })).toContainText('0,81 %');
  await page.keyboard.press('Escape');
  await expect(latest).toHaveText('7 abr 2026');
  await page.getByRole('button', { name: 'Gráfico', exact: true }).press('Enter');
  await expect(page.locator('.cursor-date')).toHaveText('7 abr 2026');
  await expect(cursor).toHaveAttribute('aria-valuetext', '7 abr 2026');
  await expect(page.locator('.reading')).toContainText('Sin observaciones: 3 abr 2026 – 6 abr 2026.');
  await expect(ranks).toHaveText(order);
  await expect(page).toHaveURL(start);
  await pause.press('Enter');
  await expect(play).toBeFocused();
  await expect(page).toHaveURL(/at=2026-04-07/);
  await analysis.press('Enter');
  await expect(daily.getByRole('rowheader').first()).toHaveText('AUD');
  await page.keyboard.press('Escape');
  await expect(page.locator('.reading')).toHaveAttribute('aria-live', 'polite');
  await page.clock.runFor(2000);
  await expect(cursor).toHaveAttribute('aria-valuetext', '7 abr 2026');
  const plot = page.locator('.plot svg');
  const clip = plot.locator('clipPath rect');
  await expect(plot.locator('text[text-anchor="end"]')).toHaveText('8 abr');
  const width = await clip.getAttribute('width');
  await plot.hover({ position: { x: 40, y: 45 } });
  await expect(cursor).toHaveAttribute('aria-valuetext', '1 abr 2026');
  await expect(plot.locator('.cursor-date')).toHaveText('1 abr 2026');
  await expect(page.getByTestId('change')).toHaveText('0,00 %');
  await expect(clip).toHaveAttribute('width', width!);
  await expect(page).toHaveURL(/at=2026-04-07/);
  await plot.hover({ position: { x: (await plot.boundingBox())!.width - 15, y: 45 } });
  await expect(cursor).toHaveAttribute('aria-valuetext', '7 abr 2026');
  await expect(clip).toHaveAttribute('width', width!);
  await plot.hover({ position: { x: 40, y: 45 } });
  await play.hover();
  await expect(cursor).toHaveAttribute('aria-valuetext', '7 abr 2026');
  await play.press('Enter');
  const row = page.getByRole('button', { name: 'Comparar CHF', exact: true });
  await row.focus();
  await page.clock.runFor(3000);
  await expect(play).toBeVisible();
  await expect(row).toBeFocused();
  await expect(page).toHaveURL(start);
  await page.goBack();
  await expect(page).toHaveURL(/at=2026-04-07/);
  await page.goBack();
  await expect(page).toHaveURL(start);
});

test('table, manual stepping and language restore the same confirmed session on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await open(page, 'en');
  await page.getByRole('button', { name: 'Explore', exact: true }).click();
  const cursor = page.getByRole('slider');
  await cursor.press('Home');
  await expect(page).toHaveURL(/at=2015-01-14/);
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible();
  await play.press('Enter');
  await page.clock.runFor(1000);
  await expect(page.getByTestId('change')).toHaveText('+16.83%');
  const table = page.getByRole('table', { name: /latest sessions/ });
  await expect(table.getByRole('rowheader')).toHaveText(['15 Jan 2015', '14 Jan 2015']);
  await expect(page.getByRole('button', { name: /^Announcement/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/at=2015-01-14/);
  await page.getByRole('button', { name: 'Previous session' }).press('Enter');
  await page.clock.runFor(3000);
  await expect(play).toBeVisible();
  await expect(cursor).toHaveAttribute('aria-valuetext', '14 Jan 2015');
  await expect(table.getByRole('rowheader')).toHaveCount(1);
  await cursor.press('ArrowRight');
  await expect(page).toHaveURL(/at=2015-01-15/);
  await page.clock.resume();
  await page.getByRole('link', { name: 'Español' }).click();
  await expect(page).toHaveURL(/\/es\/fx\/#.*at=2015-01-15/);
  await expect(page.getByTestId('change')).toHaveText('+16,83 %');
  await expect(cursor).toHaveAttribute('aria-valuetext', '15 ene 2015');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('the last frame preserves focus on Next without allowing another step', async ({ page }) => {
  await open(page, 'en');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Explore').click();
  await expect(page).toHaveURL(/at=2015-01-15/);
  await button('Play').press('Enter');
  const next = button('Next session');
  await next.focus();
  await expect(next).toBeFocused();
  await page.clock.runFor(1000);
  await expect(page).toHaveURL(/at=2015-01-16/);
  await expect(next).toBeDisabled();
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', '16 Jan 2015');
  await expect(page).toHaveURL(/at=2015-01-16/);
  await page.keyboard.press('Shift+Tab');
  await expect(button('Previous session')).toBeFocused();
});

test('hiding the page pauses without navigation; Back cancels playback', async ({ page }) => {
  await open(page, 'en');
  const cursor = page.getByRole('slider');
  await cursor.press('Home');
  const base = await cursor.inputValue();
  await cursor.press('ArrowRight');
  const link = page.url();
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeVisible();
  await play.press('Enter');
  await page.clock.runFor(1000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(3000);
  await expect(play).toBeVisible();
  await expect(cursor).toHaveValue(String(Number(base) + 2));
  await expect(page).toHaveURL(link);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(3000);
  await expect(play).toBeVisible();
  await expect(cursor).toHaveValue(String(Number(base) + 2));
  await expect(page).toHaveURL(link);
  await play.press('Enter');
  await page.clock.runFor(1000);
  await expect(cursor).toHaveValue(String(Number(base) + 3));
  await page.goBack();
  await page.clock.runFor(3000);
  await expect(play).toBeVisible();
  await expect(cursor).toHaveValue(base);
});

test('Back discards a frame outside the restored interval; a manual pair change keeps the visible session', async ({ page }) => {
  await open(page, 'es');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const cursor = page.getByRole('slider');
  await button('Elegir fechas').click();
  await page.getByLabel('Desde', { exact: true }).fill('2026-04-01');
  await page.getByLabel('Hasta', { exact: true }).fill('2026-04-08');
  await button('Aplicar fechas').click();
  await expect(page).toHaveURL(/at=2026-04-08/);
  const april = page.url();
  await button('Explorar').click();
  await expect(page).toHaveURL(/at=2015-01-15/);
  await button('Reproducir').press('Enter');
  await expect(button('Velocidad 1×. Cambiar a 2×')).toBeFocused();
  await expect(button('Pausar')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(april);
  await expect(button('Reproducir')).toBeVisible();
  await expect(cursor).toHaveAttribute('aria-valuetext', '8 abr 2026');
  await button('Reproducir').press('Enter');
  await page.clock.runFor(1000);
  await button('Invertir par').press('Enter');
  await page.clock.runFor(3000);
  await expect(page).toHaveURL(/pair=EUR-CHF.*at=2026-04-02/);
  await expect(cursor).toHaveAttribute('aria-valuetext', '2 abr 2026');
  await expect(button('Reproducir')).toBeVisible();
});

test('Back restores the full graph and pointer inspection even if the paused date matches', async ({ page }) => {
  await open(page, 'en');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Explore').click();
  await expect(page).toHaveURL(/at=2015-01-15/);
  const original = page.url();
  await button('Swap currencies').click();
  await expect(page).toHaveURL(/pair=EUR-CHF.*at=2015-01-15/);
  const swapped = page.url();
  await button('Play').press('Enter');
  await button('Pause').press('Enter');
  await expect(page).toHaveURL(swapped);
  const plot = page.locator('.plot svg');
  await expect(plot.locator('clipPath')).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(original);
  await expect(plot.locator('[clip-path]')).toHaveCount(0);
  await plot.hover({ position: { x: 42, y: 40 } });
  await expect(plot.locator('.cursor-date')).toHaveText('14 Jan 2015');
});
