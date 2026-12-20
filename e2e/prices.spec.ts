import { expect, test } from '@playwright/test';
import { readHistory } from '../src/lib/ecb.ts';
import { euroBaskets } from '../src/lib/euro-baskets.ts';
import { eurSek, eurSekChange } from '../src/lib/eurostat.ts';
import { currencies, exchange, levels } from '../src/lib/fx.ts';
import { dueDates } from '../src/lib/updates.ts';

test('EUR/SEK starts the next row of questions without an extra shortcut above the chart', async ({ page }) => {
  await page.goto('/en/fx/');
  const questions = page.getByRole('region', { name: 'What would you like to explore?' });
  const example = questions.getByRole('button', { name: /EUR\/SEK and prices/ });
  await expect(example).toBeVisible();
  await expect(page.getByRole('button', { name: /EUR\/SEK and prices/ })).toHaveCount(1);
  await expect(example).toContainText('How much did the euro gain in real terms?');
  await page.evaluate(() => document.fonts.ready);
  for (const [width, columns] of [[1440, 4], [820, 2], [320, 1]]) {
    await page.setViewportSize({ width, height: 820 });
    const slots = await questions.locator('.options > *').evaluateAll(elements =>
      elements.map(el => el.getBoundingClientRect().toJSON()));
    expect(slots).toHaveLength(6);
    expect(new Set(slots.map(slot => slot.left)).size).toBe(columns);
    expect(slots[4].top).toBeGreaterThan(slots[3].top);
    expect(slots[4].left).toBe(slots[0].left);
    expect(slots[4].width).toBe(slots[0].width);
    await expect(questions.getByRole('button').nth(4)).toHaveAccessibleName(/EUR\/SEK and prices/);
    await expect(questions.getByRole('button').nth(5)).toHaveAccessibleName(/Convert currencies/);
    expect(slots[5].left).toBe(slots[1].left);
    expect(slots[5].top).toBe(columns === 1 ? slots[4].bottom : slots[4].top);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('EUR/SEK shows how relative prices change the result without changing the daily view', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: '1M', exact: true }).click();
  await expect(page).toHaveURL(/base=/);
  const url = page.url();
  const cursor = page.getByRole('slider');
  const day = await cursor.inputValue();
  await page.getByRole('button', { name: 'Preguntas', exact: true }).click();
  const launch = page.getByRole('region', { name: '¿Qué quieres explorar?' }).getByRole('button', { name: 'EUR/SEK y precios' });
  await expect(launch).toHaveAttribute('aria-haspopup', 'dialog');
  await launch.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'EUR/SEK: cambio nominal y real' });
  await expect(dialog.getByRole('heading')).toBeFocused();
  await expect(dialog.getByText(/agosto.*septiembre de 2026/i)).toBeVisible();
  await expect(dialog.getByText(/11,0232.*11,2329 SEK/)).toBeVisible();
  await expect(dialog.getByRole('term')).toHaveText(['Nominal', 'Real']);
  await expect(dialog.getByRole('definition')).toHaveText(['+1,90 %', '+1,56 %']);
  const bars = await dialog.locator('dd rect').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().width));
  expect(bars[1] / bars[0]).toBeCloseTo(0.01561645562 / 0.01902351404, 3);
  await expect(dialog.getByRole('row', { name: /^Zona euro/ }).getByRole('cell')).toHaveText(['103,69', '104,32', '+0,61 %']);
  await expect(dialog.getByRole('row', { name: /^Suecia/ }).getByRole('cell')).toHaveText(['100,52', '101,47', '+0,95 %']);
  await expect(dialog.getByText(/precios subieron más en Suecia/)).toBeVisible();
  const comparison = dialog.getByRole('table', { name: 'El euro frente a tres referencias' });
  await expect(comparison.getByRole('columnheader')).toHaveText(['Referencia', 'Nominal', 'Real']);
  await expect(comparison.getByRole('rowheader')).toHaveText(['EUR/SEK', 'MF11', 'BIS']);
  await expect(comparison.getByRole('cell')).toHaveText([
    '+1,90 %', '+1,56 %', '−0,18 %', 'No calculada', '−0,26 %', '−0,07 %'
  ]);
  await expect(dialog.getByText(/cuatro divisas.*seis/)).toBeVisible();
  await expect(dialog.getByText(/20 dic 2026/)).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Tipos de cambio' })).toHaveAttribute('href', /eurostat\/databrowser\/view\/ert_bil_eur_m\//);
  await expect(dialog.getByRole('link', { name: 'IPCA' })).toHaveAttribute('href', /eurostat\/databrowser\/view\/prc_hicp_minr\//);
  await dialog.locator('summary').press('Enter');
  await expect(dialog.getByText(/medias mensuales.*cierres/)).toBeVisible();
  await expect(dialog.getByText(/21 sesiones.*22.*pesos iguales/)).toBeVisible();
  await expect(dialog.getByText(/17 dic 2026/)).toBeVisible();
  await expect(dialog.getByText(/19 dic 2026/)).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'BCE' })).toHaveAttribute('href', /^https:\/\/www\.ecb\.europa\.eu\//);
  await expect(dialog.getByRole('link', { name: 'BIS', exact: true })).toHaveAttribute('href', 'https://data.bis.org/topics/EER');
  await expect(dialog.getByRole('link', { name: 'Condiciones del BIS' })).toHaveAttribute('href', 'https://data.bis.org/help/legal');
  await expect(dialog.locator('details').getByText(/MF11.*BIS/)).toBeVisible();
  await expect(dialog.getByText(/revisiones/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await expect(page).toHaveURL(url);
  await expect(cursor).toHaveValue(day);
});

test('the euro rose against SEK but fell in MF11 and the BIS basket in the same months', async ({ page }) => {
  const archive = page.waitForResponse(/\/eurofxref-hist\./);
  await page.goto('/es/fx/');
  const response = await archive;
  const hash = await page.locator('.archive-hash').first().innerText();
  const history = await readHistory(await response.body(), hash.replace('SHA-256: ', ''));
  const sessions = history.filter(({ date }) => date >= '2026-08-01' && date <= '2026-09-30');
  expect(sessions.map(row => row.date)).toEqual(dueDates('2026-07-31', '2026-09-30'));

  // Eurostat publishes arithmetic means. For MF11, keep a single daily base across both months.
  const months = eurSek.fx.map(({ month, level }, i) => {
    const rows = sessions.filter(row => row.date.startsWith(month));
    expect(rows).toHaveLength([21, 22][i]);
    const sum = rows.reduce((total, row) => total + exchange(row.quotes, 'EUR', 'SEK'), 0);
    expect(sum / rows.length).toBeCloseTo(level, 4);
    return rows.map(row => levels(sessions[0].quotes, row.quotes));
  });
  expect(eurSekChange?.nominal).toBeGreaterThan(0);
  expect(eurSekChange?.real).toBeGreaterThan(0);

  const changes = currencies.map(code => {
    const [start, end] = months.map(days =>
      Math.exp(days.reduce((sum, day) => sum + Math.log(day[code]), 0) / days.length));
    return { code, change: end / start - 1 };
  });
  const euro = changes.find(row => row.code === 'EUR')!.change;
  expect(euro).toBeCloseTo(-0.0017521442313719115, 12);
  expect(euroBaskets.mf11.factor).toBeCloseTo(1 + euro, 12);
  expect(changes.filter(row => row.change < euro)).toHaveLength(4);
  expect(changes.filter(row => row.change > euro)).toHaveLength(6);

  await page.getByRole('button', { name: 'Tipos efectivos' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Elegir meses/ }).click();
  const picker = page.getByRole('dialog', { name: 'Elegir meses', exact: true });
  await picker.getByLabel('Desde').fill(eurSek.fx[0].month);
  await picker.getByLabel('Hasta').fill(eurSek.fx[1].month);
  await picker.getByRole('button', { name: 'Aplicar fechas' }).click();
  await expect(dialog.getByRole('row', { name: /^EUR/ }).getByRole('cell')).toHaveText([
    /−0,26\s%.*109,38.*109,10/, /−0,07\s%.*103,30.*103,23/
  ]);
});

test('the price comparison fits a phone and needs neither the ECB archive nor an external request', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.route('**/*.zip', route => route.abort());
  const external: string[] = [];
  await page.goto('/en/fx/');
  const origin = new URL(page.url()).origin;
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external.push(request.url()); });
  await expect(page.getByRole('alert')).toContainText('ECB archive');
  await expect(page.getByRole('button', { name: /Convert currencies/ })).toHaveCount(0);
  const launch = page.getByRole('button', { name: 'EUR/SEK and prices' });
  await expect(launch).toBeVisible();
  const bis = page.getByRole('button', { name: 'Effective exchange rates' });
  expect((await launch.boundingBox())!.y).toBe((await bis.boundingBox())!.y);
  await launch.click();
  const dialog = page.getByRole('dialog', { name: 'EUR/SEK: nominal and real changes' });
  await expect(dialog.getByText(/August.*September 2026/)).toBeVisible();
  await expect(dialog.getByText(/11\.0232.*11\.2329 SEK/)).toBeVisible();
  await expect(dialog.getByRole('definition')).toHaveText(['+1.90%', '+1.56%']);
  const prices = dialog.getByRole('table', { name: /Harmonised index/ });
  await expect(prices.getByRole('cell')).toHaveText(['103.69', '104.32', '+0.61%', '100.52', '101.47', '+0.95%']);
  const comparison = dialog.getByRole('table', { name: 'The euro against three benchmarks' });
  await expect(comparison.getByRole('columnheader')).toHaveText(['Benchmark', 'Nominal', 'Real']);
  await expect(comparison.getByRole('rowheader')).toHaveText(['EUR/SEK', 'MF11', 'BIS']);
  await expect(comparison.getByRole('cell')).toHaveText([
    '+1.90%', '+1.56%', '−0.18%', 'Not calculated', '−0.26%', '−0.07%'
  ]);
  await expect(dialog.getByText(/four currencies.*six/)).toBeVisible();
  await expect(dialog.getByText(/20 Dec 2026/)).toBeVisible();
  await dialog.locator('summary').click();
  await expect(dialog.getByText(/monthly averages.*closing rates/)).toBeVisible();
  await expect(dialog.getByText(/revisions/)).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.mouse.click(2, 2);
  await expect(launch).toBeFocused();
  expect(external).toEqual([]);
});

test('a failed on-demand price module does not prevent opening the BIS comparison', async ({ page }) => {
  await page.goto('/es/fx/');
  const launch = page.getByRole('button', { name: 'EUR/SEK y precios' });
  await expect(launch).toBeVisible();
  await page.route('**/*.js', route => route.abort());
  await launch.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('EUR/SEK');
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(launch).toBeFocused();
  await page.unroute('**/*.js');
  await page.getByRole('button', { name: 'Tipos efectivos' }).click();
  await expect(dialog.getByRole('rowheader')).toHaveCount(11);
});
