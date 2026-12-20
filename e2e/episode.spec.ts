import { expect, test } from '@playwright/test';
import { compareFranc } from './franc';

test('featured events follow the analysis and group historical episodes in both languages', async ({ page }) => {
  for (const [lang, heading, title] of [
    ['es', 'Eventos destacados', '¿Cómo se movieron las divisas en días clave?'],
    ['en', 'Featured events', 'How did currencies move on key dates?']
  ]) {
    await page.goto(`/${lang}/fx/`);
    const events = page.getByRole('region', { name: heading });
    await expect(events.getByRole('heading', { name: heading, level: 2 })).toBeVisible();
    await expect(events.getByRole('heading', { name: title, level: 3 })).toBeVisible();
    await expect(events).toContainText('JPY/USD · GBP/EUR · CHF/EUR');
    const analysis = page.getByRole('button', { name: /Análisis de MF11|MF11 analysis/ });
    const bottom = await analysis.evaluate(el => el.getBoundingClientRect().bottom);
    expect((await events.boundingBox())!.y).toBeGreaterThanOrEqual(bottom);
    const url = page.url();
    await events.getByRole('button').click();
    const dialog = page.getByRole('dialog', { name: heading });
    const es = lang === 'es';
    const tabs = dialog.getByRole('tablist', { name: es ? 'Episodio' : 'Episode' }).getByRole('tab');
    await expect(tabs).toHaveText([
      es ? 'Banco de Japón · 2022' : 'Bank of Japan · 2022', 'Brexit · 2016',
      es ? 'Banco Nacional Suizo · 2015' : 'Swiss National Bank · 2015'
    ]);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.getByRole('tabpanel')).toHaveAccessibleName(es ? 'Banco de Japón · 2022' : 'Bank of Japan · 2022');
    const date = dialog.locator('.cursor-date');
    const after = dialog.getByRole('button', { name: /Después|After/ });
    const source = dialog.getByRole('link');
    await expect(date).toHaveText(es ? '20 dic 2022' : '20 Dec 2022');
    await expect(dialog).toContainText(es ? '1 JPY = 0,0075395 USD' : '1 JPY = 0.0075395 USD');
    await expect(dialog).toContainText(es ? '+2,90 %' : '+2.90%');
    await expect(source).toHaveAttribute('href', 'https://www.boj.or.jp/en/mopo/mpmdeci/mpr_2022/k221220a.pdf');
    await after.click();
    await expect(dialog).toContainText(es ? '+3,48 %' : '+3.48%');
    await tabs.first().press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.getByRole('tabpanel')).toHaveAccessibleName('Brexit · 2016');
    await expect(date).toHaveText(es ? '24 jun 2016' : '24 Jun 2016');
    await expect(dialog).toContainText(es ? '1 GBP = 1,2384 EUR' : '1 GBP = 1.2384 EUR');
    await expect(dialog).toContainText(es ? '−5,15 %' : '−5.15%');
    await expect(source).toHaveAttribute('href', 'https://www.electoralcommission.org.uk/sites/default/files/pdf_file/2016-EU-referendum-report.pdf');
    await after.press('Enter');
    await expect(date).toHaveText(es ? '27 jun 2016' : '27 Jun 2016');
    await expect(dialog).toContainText(es ? '−8,16 %' : '−8.16%');
    await tabs.nth(1).press('End');
    await expect(tabs.last()).toBeFocused();
    await expect(date).toHaveText(es ? '15 ene 2015' : '15 Jan 2015');
    await page.keyboard.press('Home');
    await expect(tabs.first()).toBeFocused();
    await expect(date).toHaveText(es ? '20 dic 2022' : '20 Dec 2022');
    await page.keyboard.press('ArrowLeft');
    await expect(tabs.last()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: /Antes|Before/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(events.getByRole('button')).toBeFocused();
    await expect(page).toHaveURL(url);
  }
});

test('the six questions do not depend on the chart selection or a valid comparison link', async ({ page }) => {
  await page.goto('/es/fx/');
  const cards = page.getByRole('region', { name: '¿Qué quieres explorar?' }).getByRole('button');
  await expect(cards).toHaveCount(6);
  const initial = await cards.allTextContents();
  await compareFranc(page);
  await page.getByRole('slider').press('Home');
  await expect(page).toHaveURL(/at=2015-01-14/);
  await expect(cards).toHaveText(initial);
  const invalid = page.url().replace(/edition=.+$/, 'edition=otra');
  await page.goto(invalid);
  await expect(page.getByRole('alert')).toContainText('edición');
  await expect(cards).toHaveText(initial);
  for (const card of await cards.all()) {
    await card.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card).toBeFocused();
    await expect(page).toHaveURL(invalid);
  }
  await expect(page.getByRole('slider')).toHaveCount(0);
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
  await expect(questions.getByRole('button')).toHaveCount(6);
  const launch = questions.getByRole('button', { name: /¿Cuánto recibiría en otra moneda al vender mi inversión/ });
  await expect(launch).toBeInViewport();
  await launch.press('Enter');
  const form = page.getByRole('dialog');
  await expect(form.getByRole('button', { name: /Fecha de compra/ })).toBeFocused();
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
  const tabs = dialog.getByRole('tab');
  await expect(tabs).toHaveCount(3);
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });
  await expect(dialog.locator('.plot svg')).toBeVisible();
  await dialog.getByRole('button', { name: /Después/ }).press('Enter');
  await expect(dialog.locator('.cursor-date')).toHaveText('21 dic 2022');
  await expect(dialog.getByRole('button', { name: 'Cerrar' })).toBeInViewport();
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
  await dialog.getByRole('tab', { name: 'Banco Nacional Suizo · 2015' }).click();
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
  await episode.getByRole('tab', { name: 'Banco Nacional Suizo · 2015' }).click();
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
  const position = { x: Math.round((await plot.boundingBox())!.width / 2), y: 40 };
  await plot.hover({ position });
  await expect(plot.locator('.cursor-date')).toHaveText('15 ene 2015');
  await expect(episode.getByRole('button', { name: /Antes/ })).toHaveAttribute('aria-pressed', 'true');
  await plot.click({ position });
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
