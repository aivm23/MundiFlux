import { expect, test } from '@playwright/test';
import { compareFranc } from './franc';

test('featured events follow the analysis and group historical episodes in both languages', async ({ page }) => {
  for (const [lang, heading, title] of [
    ['es', 'Eventos destacados', '¿Qué ocurrió con el franco suizo en enero de 2015?'],
    ['en', 'Featured events', 'What happened to the Swiss franc in January 2015?']
  ]) {
    await page.goto(`/${lang}/fx/`);
    const events = page.getByRole('region', { name: heading });
    await expect(events.getByRole('heading', { name: heading, level: 2 })).toBeVisible();
    await expect(events.getByRole('heading', { name: title, level: 3 })).toBeVisible();
    await expect(events.getByRole('region', { name: title })).toContainText('CHF/EUR');
    const analysis = page.getByRole('button', { name: /Análisis de MF11|MF11 analysis/ });
    const bottom = await analysis.evaluate(el => el.getBoundingClientRect().bottom);
    expect((await events.boundingBox())!.y).toBeGreaterThanOrEqual(bottom);
  }
});

test('questions keep the comparison and open the real investment form', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Cruces', exact: true }).click();
  await page.getByRole('button', { name: 'Matriz completa' }).click();
  const matrix = page.getByRole('table', { name: /Matriz de cruces/ });
  await expect(matrix.getByRole('button')).toHaveCount(110);
  const url = page.url();
  await page.getByRole('button', { name: 'Preguntas', exact: true }).press('Enter');
  const questions = page.getByRole('region', { name: '¿Qué quieres explorar?' });
  await expect(questions.getByRole('heading', { name: '¿Qué quieres explorar?' })).toBeFocused();
  await expect(questions.getByRole('button', { name: /Análisis de MF11/ })).toHaveCount(0);
  await expect(questions.getByRole('button')).toHaveCount(3);
  const launch = questions.getByRole('button', { name: /¿Cuánto recibiría si vendiera mi inversión en dólares/ });
  await expect(launch).toBeInViewport();
  await launch.press('Enter');
  const form = page.getByRole('dialog');
  await expect(form.getByLabel('Fecha de compra')).toBeFocused();
  await expect(form.getByLabel('Inversión inicial en USD')).toBeEditable();
  await expect(form.getByLabel('Valor actual en USD')).toBeEditable();
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await expect(page).toHaveURL(url);
  await expect(matrix).toBeVisible();
  const explore = questions.getByRole('button', { name: 'Explorar', exact: true });
  await expect(explore).toHaveAttribute('aria-haspopup', 'dialog');
  await explore.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading').first()).toBeFocused();
  await expect(dialog.locator('.plot svg')).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(explore).toBeFocused();
  await expect(page).toHaveURL(url);
  await expect(matrix.getByRole('button')).toHaveCount(110);
});

test('an event draws its chart in view, then restores the previous table, pair, dates, cursor and crosses', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: '6M' }).click();
  await page.getByLabel('Divisa de origen').selectOption('USD');
  await page.getByRole('slider').press('ArrowLeft');
  await page.getByRole('button', { name: 'Cruces', exact: true }).click();
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  const table = page.getByRole('table', { name: /Evolución de USD y EUR/ });
  await expect(table).toBeVisible();
  const url = page.url(), data = await table.innerText();
  const grid = page.getByRole('table', { name: /Matriz de cruces/ });
  expect((await grid.boundingBox())!.x).toBeGreaterThan((await table.boundingBox())!.x);
  const launch = page.getByRole('button', { name: 'Explorar', exact: true });
  await launch.focus();
  const position = await page.evaluate(() => [window.scrollY, history.length]);
  await launch.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.plot svg')).toBeInViewport({ ratio: 1 });
  await expect(dialog).toContainText('+16,83 %');
  await dialog.getByRole('button', { name: /Después/ }).click();
  await expect(dialog).toContainText('+18,58 %');
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(launch).toBeFocused();
  expect(await page.evaluate(() => [window.scrollY, history.length])).toEqual(position);
  await expect(page).toHaveURL(url);
  await expect(table).toBeVisible();
  expect(await table.innerText()).toBe(data);
  await expect(grid.getByRole('button')).toHaveCount(110);
  await expect(page.getByRole('button', { name: 'Tabla', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('the Swiss franc episode opens the announcement between adjacent ECB sessions', async ({ page }) => {
  await page.goto('/es/fx/');
  const url = page.url();
  const main = page.locator('.board .plot svg');
  const original = await main.innerHTML();
  await page.getByRole('button', { name: 'Explorar', exact: true }).click();
  const episode = page.getByRole('dialog');
  await expect(episode).toContainText('1,20 CHF por euro');
  await expect(episode.getByRole('link', { name: /Comunicado/ })).toHaveAttribute('href', /^https:\/\/www\.snb\.ch\/.+pre_20150115\.en\.pdf$/);
  const plot = episode.locator('.plot svg');
  await expect(plot.locator('.cursor-date')).toHaveText('15 ene 2015');
  await expect(episode).toContainText('+16,83 %');
  await expect(episode).toContainText('114,00');
  await expect(episode).toContainText('97,58');
  await expect(episode).toContainText('supera a 10');
  const ids = await page.locator('.plot svg [id]').evaluateAll(nodes => nodes.map(n => n.id));
  expect(new Set(ids).size).toBe(ids.length);
  await episode.getByRole('button', { name: /Antes/ }).press('Enter');
  await expect(episode).toContainText('0,00 %');
  await expect(plot.locator('.cursor-date')).toHaveText('14 ene 2015');
  await plot.hover({ position: { x: 42, y: 40 } });
  await plot.click();
  await expect(episode.getByRole('button', { name: /Anuncio/ })).toHaveAttribute('aria-pressed', 'true');
  await episode.getByRole('button', { name: /Después/ }).click();
  await expect(episode).toContainText('+18,58 %');
  await expect(plot.locator('.cursor-date')).toHaveText('16 ene 2015');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(url);
  expect(await main.innerHTML()).toBe(original);
});

test('old links open the original three sessions as an ordinary comparison', async ({ page }) => {
  await page.goto('/es/fx/');
  await compareFranc(page);
  await page.reload();
  await expect(page.getByTestId('change')).toHaveText('+16,83 %');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Comparar CHF/ })).toContainText('10/10');
  await page.getByRole('button', { name: 'Sesión siguiente' }).click();
  await expect(page.getByTestId('change')).toHaveText('+18,58 %');
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  const history = page.getByRole('table', { name: /Evolución de CHF y EUR/ });
  await expect(history.getByRole('row')).toHaveCount(4);
  await expect(history.getByRole('row', { name: /15 ene 2015/ })).toContainText('114,00');
  await expect(history.getByRole('row', { name: /15 ene 2015/ })).toContainText('97,58');
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.goto(page.url().replace(/edition=[a-f0-9]+/, 'edition=otra'));
  await expect(page.getByRole('slider')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
