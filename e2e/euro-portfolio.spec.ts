import { expect, test } from '@playwright/test';
import projection from '../src/lib/markets/portfolio.json' with { type: 'json' };
import { chooseObservation } from './observation.ts';

const source = 'https://ec.europa.eu/eurostat/databrowser/view/bop_eu6_m/default/table?lang=en';

const instruments = ['total', 'equity', 'debt'] as const;
type Direction = { assetsTenths: number; liabilitiesTenths: number };
type Observation = { month: string } & Record<typeof instruments[number], Direction>;
type Lang = 'es' | 'en';
const observations: Observation[] = JSON.parse(projection.data);
const months = observations.map(row => row.month);
const latest = projection.through;
const first = months[0];
const locale = { es: 'es-ES', en: 'en-GB' };
const monthText = (lang: Lang, month: string) => new Intl.DateTimeFormat(locale[lang], {
  month: 'short', year: 'numeric', timeZone: 'UTC'
}).format(new Date(month));
const amount = (lang: Lang, tenths: number) => new Intl.NumberFormat(locale[lang], {
  minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: 'always', signDisplay: 'exceptZero'
}).format(tenths / 10).replace('-', '−');

function shift(month: string, delta: number) {
  const day = new Date(`${month}-01T00:00:00Z`);
  day.setUTCMonth(day.getUTCMonth() + delta);
  return day.toISOString().slice(0, 7);
}

function expectedWindow(end: string, length: number) {
  const start = shift(end, 1 - length);
  const rows = observations.filter(row => row.month >= start && row.month <= end);
  if (rows.length !== length) return null;
  const sum = (item: typeof instruments[number]) => {
    const assets = rows.reduce((total, row) => total + row[item].assetsTenths, 0);
    const liabilities = rows.reduce((total, row) => total + row[item].liabilitiesTenths, 0);
    return [assets, liabilities, assets - liabilities] as const;
  };
  return { start, end, total: sum('total'), equity: sum('equity'), debt: sum('debt') };
}
const firstYear = months.find(month => expectedWindow(month, 12))!;
const latestYear = months.findLast(month => expectedWindow(month, 12))!;
type Window = NonNullable<ReturnType<typeof expectedWindow>>;
const amounts = (lang: Lang, values: readonly number[]) => values.map(value => amount(lang, value));
const windowText = (lang: Lang, { start, end }: Window) =>
  start === end ? monthText(lang, end) : `${monthText(lang, start)} – ${monthText(lang, end)}`;

function changeFromPrior(lang: Lang, end: string, length: number) {
  const current = expectedWindow(end, length)!;
  const prior = expectedWindow(shift(end, -12), length)!;
  return amounts(lang, [
    current.total[1] - prior.total[1], current.debt[1] - prior.debt[1], current.equity[1] - prior.equity[1],
    current.total[0] - prior.total[0], current.total[2] - prior.total[2]
  ]);
}

function closes(end: string, length: number) {
  return months.filter(month => month <= end).flatMap(month => expectedWindow(month, length) ?? []);
}

function description(lang: Lang, windows: Window[], length: number) {
  const spanish = lang === 'es';
  const label = length === 1 ? (spanish ? 'Mensual' : 'Monthly') : (spanish ? 'Últimos 12 meses' : 'Last 12 months');
  const units = spanish ? 'Millones de euros' : 'EUR millions';
  const fields = spanish ? ['Activos', 'Pasivos', 'Saldo neto'] : ['Assets', 'Liabilities', 'Net balance'];
  const totals = ({ total }: Window) => amounts(lang, total).map((value, i) => `${fields[i]}: ${value}`).join('; ');
  const from = windows[0];
  const to = windows.at(-1)!;
  const multiple = windows.length > 1;
  const range = windowText(lang, { ...to, start: from.end });
  const prefix = spanish ? (multiple ? 'cierres' : 'cierre') : (multiple ? 'closes' : 'close');
  const count = new Intl.NumberFormat(locale[lang]).format(windows.length);
  const firstClose = multiple ? `${spanish ? 'Primer cierre' : 'First close'}: ${totals(from)}. ` : '';
  const lastClose = `${spanish ? 'Último cierre' : 'Last close'}: ${totals(to)}.`;
  const instruction = spanish ? 'Elige un mes de cierre para consultar sus cifras en la tabla.' :
    'Choose an ending month to read its figures in the table.';
  return `${label}. ${count} ${prefix}: ${range}. ${units}. ${firstClose}${lastClose} ${instruction}`;
}

function lineSegments(windows: Window[]) {
  const lines: number[] = [];
  for (const [i, reading] of windows.entries()) {
    if (i > 0 && shift(windows[i - 1].end, 1) === reading.end) lines[lines.length - 1]++;
    else lines.push(0);
  }
  return [...lines, ...lines, ...lines];
}

function latestAnnualTurn(end: string) {
  for (const month of months.filter(month => month <= end).reverse()) {
    const middleMonth = shift(month, -1);
    const previous = expectedWindow(shift(month, -2), 12)?.total[2];
    const middle = expectedWindow(middleMonth, 12)?.total[2];
    const next = expectedWindow(month, 12)?.total[2];
    if (previous === undefined || middle === undefined || next === undefined) continue;
    if (middle > Math.max(previous, next)) return { label: 'Local peak', middle: middleMonth, confirmed: month };
    if (middle < Math.min(previous, next)) return { label: 'Local trough', middle: middleMonth, confirmed: month };
  }
  return null;
}

test('Capital compares both portfolio directions, their net and their trailing 12-month breakdown', async ({ page }) => {
  await page.goto('/es/capital/');
  const url = page.url();
  const title = 'Cartera de la eurozona';
  const launch = page.getByRole('button', { name: title, exact: true });
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  await expect(dialog).toHaveCount(0);
  await launch.press('Enter');
  await expect(dialog.getByRole('heading', { name: title })).toBeFocused();
  await expect(dialog).toContainText('eurozona en el exterior (activos)');
  await expect(dialog).toContainText('exterior en la eurozona (pasivos)');
  const month = dialog.getByRole('button', { name: /^Mes de cierre:/ });
  const period = dialog.getByRole('combobox', { name: 'Periodo' });
  const table = dialog.getByRole('table');
  const cells = (row: RegExp) => table.getByRole('row', { name: row }).getByRole('cell');
  const monthly = expectedWindow(latest, 1)!;
  const annual = expectedWindow(latestYear, 12)!;
  await expect(month).toHaveText(monthText('es', latest));
  await expect(period).toHaveValue('month');
  await expect(table).toHaveAccessibleName(`${windowText('es', monthly)} Millones de euros`);
  await expect(table.getByRole('columnheader')).toHaveText(['Instrumento', 'Activos', 'Pasivos', 'Saldo neto']);
  await expect(cells(/^Total/)).toHaveText(amounts('es', monthly.total));
  await expect(cells(/^Renta variable y fondos/)).toHaveText(amounts('es', monthly.equity));
  await expect(cells(/^Deuda/)).toHaveText(amounts('es', monthly.debt));

  await chooseObservation(month, latestYear);
  await period.selectOption({ label: 'Últimos 12 meses' });
  await expect(table).toHaveAccessibleName(`${windowText('es', annual)} Millones de euros`);
  await expect(cells(/^Total/)).toHaveText(amounts('es', annual.total));
  await expect(cells(/^Renta variable y fondos/)).toHaveText(amounts('es', annual.equity));
  await expect(cells(/^Deuda/)).toHaveText(amounts('es', annual.debt));
  await expect(dialog.getByRole('link', { name: 'BCE vía Eurostat (bop_eu6_m)' })).toHaveAttribute('href', source);
  await expect(dialog).toContainText('composición fija');
  await expect(dialog).toContainText('sin ajuste estacional ni de calendario');
  await expect(dialog).toContainText(`Cobertura de la cartera: ${monthText('es', first)} – ${monthText('es', latest)}`);
  await expect(dialog.getByText('Consultado en Eurostat:', { exact: true }).locator('..').locator('time'))
    .toHaveAttribute('datetime', projection.accessed);
  await expect(dialog).toContainText('Saldo neto = activos − pasivos');
  await expect(dialog).toContainText('MundiFlux calcula');
  await expect(dialog).toContainText('La fuente puede revisarlos.');
  await expect(page).toHaveURL(url);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launch).toBeFocused();
});

test('the English portfolio consultation works at 320px without showing incomplete annual sums', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/en/capital/');
  const title = 'Euro area portfolio flows';
  await page.getByRole('button', { name: title, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  const month = dialog.getByRole('button', { name: /^Ending month:/ });
  const period = dialog.getByRole('combobox', { name: 'Period' });
  const table = dialog.getByRole('table');
  const total = table.getByRole('row', { name: /^Total/ }).getByRole('cell');
  await expect(dialog).toContainText('foreign portfolio investment in the euro area (liabilities)');
  const annual = expectedWindow(latestYear, 12)!;
  await chooseObservation(month, latestYear);
  await period.selectOption({ label: 'Last 12 months' });
  await expect(table).toHaveAccessibleName(`${windowText('en', annual)} EUR millions`);
  await expect(total).toHaveText(amounts('en', annual.total));
  expect(await dialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
  expect(await table.getByRole('rowheader').evaluateAll(headers => headers.map(header => {
    const range = document.createRange();
    range.selectNodeContents(header);
    return range.getClientRects().length;
  }))).toEqual([1, 1, 1]);

  await chooseObservation(month, first);
  const firstLabel = monthText('en', first);
  await expect(table).toHaveCount(0);
  await expect(dialog.getByRole('status')).toHaveText(
    `${firstLabel}: 12 months of observations are not yet available. Try ${monthText('en', firstYear)} or later, or switch to Monthly.`
  );
  await period.selectOption({ label: 'Monthly' });
  await expect(month).toHaveText(firstLabel);
  await expect(table).toHaveAccessibleName(`${firstLabel} EUR millions`);
  await expect(total).toHaveText(amounts('en', expectedWindow(first, 1)!.total));
  await chooseObservation(month, firstYear);
  await period.selectOption({ label: 'Last 12 months' });
  const firstAnnual = expectedWindow(firstYear, 12)!;
  await expect(table).toHaveAccessibleName(`${windowText('en', firstAnnual)} EUR millions`);
  await expect(total).toHaveText(amounts('en', firstAnnual.total));
  await expect(dialog.getByRole('link', { name: 'ECB via Eurostat (bop_eu6_m)' })).toHaveAttribute('href', source);
  await expect(dialog).toContainText(`Portfolio coverage: ${monthText('en', first)} – ${monthText('en', latest)}`);
  await expect(dialog.getByText('Accessed via Eurostat:', { exact: true }).locator('..').locator('time'))
    .toHaveAttribute('datetime', projection.accessed);
  await expect(dialog).toContainText('fixed composition');
  await expect(dialog).toContainText('not seasonally or calendar adjusted');
  await expect(dialog).toContainText('Net balance = assets − liabilities');
  await expect(dialog).toContainText('MundiFlux calculates');
  await expect(dialog).toContainText('The source may revise these figures.');
});

test('the portfolio history and year-over-year answer follow the same closing month and period', async ({ page }) => {
  await page.goto('/es/capital/');
  await page.getByRole('button', { name: 'Cartera de la eurozona', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Cartera de la eurozona' });
  const month = dialog.getByRole('button', { name: /^Mes de cierre:/ });
  const period = dialog.getByRole('combobox', { name: 'Periodo' });
  const figure = dialog.getByRole('figure', { name: 'Evolución de la cartera' });
  const comparison = dialog.getByRole('region', { name: 'Variación interanual' });
  const table = dialog.getByRole('table');
  const total = table.getByRole('row', { name: /^Total/ }).getByRole('cell');
  await expect(month).toHaveCount(1);
  await expect(period).toHaveCount(1);
  const monthly = closes(latest, 1);
  await expect(figure).toHaveAccessibleDescription(description('es', monthly, 1));
  await expect(figure.getByText('Mensual · Millones de euros', { exact: true })).toBeVisible();
  await expect(figure.getByText('0', { exact: true })).toBeVisible();
  await expect(figure.getByRole('listitem')).toHaveText(['Activos', 'Pasivos', 'Saldo neto']);
  const lines = figure.locator('.portfolio-lines path');
  await expect(lines).toHaveCount(lineSegments(monthly).length);
  expect(await lines.evaluateAll(paths => new Set(paths.map(path => getComputedStyle(path).strokeDasharray)).size)).toBe(3);

  const end = '2026-10';
  await chooseObservation(month, end);
  await period.selectOption('year');
  await expect(figure).toHaveAccessibleDescription(description('es', closes(end, 12), 12));
  await expect(figure.getByText('Últimos 12 meses · Millones de euros', { exact: true })).toBeVisible();
  await expect(figure.locator('time').first()).toHaveAttribute('datetime', firstYear);
  await expect(figure.locator('time').last()).toHaveAttribute('datetime', end);
  await expect(comparison).toContainText('Los pasivos miden las transacciones netas de no residentes en la eurozona.');
  await expect(comparison.getByRole('term')).toHaveText(['Pasivos', 'Deuda', 'Renta variable y fondos', 'Activos', 'Saldo neto']);
  await expect(comparison.getByRole('definition')).toHaveText(changeFromPrior('es', end, 12));
  await expect(table).toHaveCount(1);
  await expect(table.getByRole('cell')).toHaveCount(9);
  await expect(total).toHaveText(amounts('es', expectedWindow(end, 12)!.total));

  await chooseObservation(month, '2025-10');
  await expect(figure.locator('time').last()).toHaveAttribute('datetime', '2025-10');
  const earlier = closes('2025-10', 12);
  await expect(figure).toHaveAccessibleDescription(description('es', earlier, 12));
  expect(await lines.evaluateAll(paths => paths.map(path => (path.getAttribute('d')?.match(/L/g) ?? []).length)))
    .toEqual(lineSegments(earlier));
  await expect(total).toHaveText(amounts('es', expectedWindow('2025-10', 12)!.total));
  await expect(comparison.getByRole('definition')).toHaveText(changeFromPrior('es', '2025-10', 12));
});

test('an annual balance turn is reported only once the following close confirms it', async ({ page }) => {
  await page.goto('/en/capital/');
  await page.getByRole('button', { name: 'Euro area portfolio flows', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Euro area portfolio flows' });
  const month = dialog.getByRole('button', { name: /^Ending month:/ });
  const figure = dialog.getByRole('figure', { name: 'Portfolio history' });
  const turn = dialog.getByRole('region', { name: 'Latest observed turn in the net balance' });
  const total = dialog.getByRole('row', { name: /^Total/ }).getByRole('cell');
  await dialog.getByRole('combobox', { name: 'Period' }).selectOption('year');
  for (const end of ['2026-07', '2026-08', '2026-09']) {
    await chooseObservation(month, end);
    await expect(total.last()).toHaveText(amount('en', expectedWindow(end, 12)!.total[2]));
    await expect(figure.locator('time').last()).toHaveAttribute('datetime', end);
    const expected = latestAnnualTurn(end);
    const times = turn.locator('time');
    await expect(times).toHaveCount(expected ? 2 : 0);
    const status = expected ? `${expected.label} in ${monthText('en', expected.middle)}, confirmed at the close of ${monthText('en', expected.confirmed)}.` :
      'No turn has been confirmed yet.';
    await expect(turn.locator('p')).toHaveText(
      `${status} The net balance changes direction across three consecutive closes. This is an observation, not a forecast.`
    );
    expect(await times.evaluateAll(nodes => nodes.map(node => node.getAttribute('datetime'))))
      .toEqual(expected ? [expected.middle, expected.confirmed] : []);
  }
});

test('the chart and prior-year comparison distinguish missing periods from zero', async ({ page }) => {
  await page.goto('/en/capital/');
  await page.getByRole('button', { name: 'Euro area portfolio flows', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Euro area portfolio flows' });
  const month = dialog.getByRole('button', { name: /^Ending month:/ });
  const period = dialog.getByRole('combobox', { name: 'Period' });
  const figure = dialog.getByRole('figure', { name: 'Portfolio history' });
  const comparison = dialog.getByRole('region', { name: 'Year-over-year change' });
  const table = dialog.getByRole('table');
  const firstMonthlyComparison = months.find(month => expectedWindow(shift(month, -12), 1))!;
  const beforeMonthlyComparison = months[months.indexOf(firstMonthlyComparison) - 1];
  await chooseObservation(month, beforeMonthlyComparison);
  await expect(figure).toHaveAccessibleDescription(description('en', closes(beforeMonthlyComparison, 1), 1));
  await expect(comparison).toContainText('No comparable period a year earlier.');
  await expect(comparison.getByRole('definition')).toHaveCount(0);
  await chooseObservation(month, firstMonthlyComparison);
  await expect(comparison.getByRole('definition')).toHaveText(changeFromPrior('en', firstMonthlyComparison, 1));

  await period.selectOption('year');
  await chooseObservation(month, months[months.indexOf(firstYear) - 1]);
  await expect(dialog.getByRole('status')).toContainText('12 months of observations are not yet available.');
  await expect(figure).toHaveCount(0);
  await expect(comparison).toHaveCount(0);
  await expect(table).toHaveCount(0);
  await chooseObservation(month, firstYear);
  await expect(figure).toHaveAccessibleDescription(description('en', closes(firstYear, 12), 12));
  await expect(figure.locator('time')).toHaveText([monthText('en', firstYear)]);
  await expect(figure.locator('.portfolio-lines path')).toHaveCount(3);
  expect(await figure.locator('.portfolio-lines path').evaluateAll(paths => paths.every(path =>
    path instanceof SVGPathElement && path.getTotalLength() < 1 && path.getPointAtLength(0).x === 50))).toBe(true);
  await expect(table.getByRole('row', { name: /^Total/ }).getByRole('cell'))
    .toHaveText(amounts('en', expectedWindow(firstYear, 12)!.total));
  await expect(comparison).toContainText('No comparable period a year earlier.');
  const annualCloses = closes(latest, 12).map(window => window.end);
  const firstAnnualComparison = annualCloses.find(month => expectedWindow(shift(month, -12), 12))!;
  await chooseObservation(month, annualCloses[annualCloses.indexOf(firstAnnualComparison) - 1]);
  await expect(comparison.getByRole('definition')).toHaveCount(0);
  await chooseObservation(month, firstAnnualComparison);
  await expect(comparison.getByRole('definition')).toHaveText(changeFromPrior('en', firstAnnualComparison, 12));
});

for (const [lang, title, theme, period, history, change] of [
  ['es', 'Cartera de la eurozona', 'Cambiar tema', 'Periodo', 'Evolución de la cartera', 'Variación interanual'],
  ['en', 'Euro area portfolio flows', 'Change theme', 'Period', 'Portfolio history', 'Year-over-year change']
] as const) {
  test(`${lang}: historical portfolio readings reflow at 320px with 200% text in both themes`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 840 });
    const external: string[] = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === 'http://127.0.0.1:4173') return route.continue();
      external.push(url.href);
      return route.abort();
    });
    await page.goto(`/${lang}/capital/`);
    const launch = page.getByRole('button', { name: title, exact: true });
    const dialog = page.getByRole('dialog', { name: title });
    const themeButton = page.getByRole('button', { name: theme });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    for (const dark of [false, true]) {
      await expect(themeButton).toHaveAttribute('aria-pressed', String(dark));
      await launch.press('Enter');
      await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeFocused();
      const end = '2026-10';
      await chooseObservation(dialog.getByRole('button', { name: lang === 'es' ? /^Mes de cierre:/ : /^Ending month:/ }), end);
      await dialog.getByRole('combobox', { name: period }).selectOption('year');
      const figure = dialog.getByRole('figure', { name: history });
      const comparison = dialog.getByRole('region', { name: change });
      const table = dialog.getByRole('table');
      await expect(figure).toBeVisible();
      await expect(table.getByRole('cell')).toHaveCount(9);
      const total = table.getByRole('row', { name: /^Total/ }).getByRole('cell');
      const liabilities = amount(lang, expectedWindow(end, 12)!.total[1]);
      await expect(total.nth(1)).toHaveText(liabilities);
      await expect(total.nth(1)).toBeVisible();
      await expect(comparison.getByRole('definition')).toHaveText(changeFromPrior(lang, end, 12));
      await page.evaluate(async () => { await document.fonts.ready; });
      expect(await dialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
      const tickOffsets = await figure.evaluate(element => {
        const lines = element.querySelectorAll('.portfolio-lines line');
        return [...element.querySelectorAll('.scale span')].map((label, i) => {
          const bounds = label.getBoundingClientRect();
          return Math.abs(bounds.top + bounds.height / 2 - lines[i].getBoundingClientRect().top);
        });
      });
      expect(Math.max(...tickOffsets)).toBeLessThan(1);
      const amountsAndDates = table.getByRole('cell').or(comparison.getByRole('definition')).or(figure.locator('time'));
      expect(await amountsAndDates.evaluateAll(elements => elements.every(element => {
        const bounds = element.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(element);
        return Array.from(range.getClientRects()).every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1);
      }))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(launch).toBeFocused();
      if (!dark) await themeButton.click();
    }
    expect(external).toEqual([]);
  });
}
