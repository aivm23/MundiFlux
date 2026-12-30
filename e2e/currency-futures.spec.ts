import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const edition: { through: string; accessed: string; data: string } = JSON.parse(
  readFileSync(new URL('../src/lib/markets/futures.json', import.meta.url), 'utf8')
);
type Cut = { date: string; currency: string; openInterest: number; groups: { key: string; net: number }[] };
const cuts: Cut[] = JSON.parse(edition.data);
const dates = [...new Set(cuts.map(row => row.date))].sort().reverse();
const earliest = dates.at(-1)!;
const latest = edition.through;
const cut = (currency: string, date: string) => cuts.find(row => row.currency === currency && row.date === date)!;
const formatDate = (locale: string, date: string) => new Intl.DateTimeFormat(locale, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
}).format(new Date(date));

function amounts(locale: string) {
  const signed = new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' });
  const decimal = { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' } as const;
  const share = new Intl.NumberFormat(locale, { style: 'percent', ...decimal });
  const points = new Intl.NumberFormat(locale, decimal);
  const format = (formatter: Intl.NumberFormat, value: number) => formatter.format(value).replace('-', '−');
  const cells = (net: number, interest: number) => [format(signed, net), interest ? format(share, net / interest) : '—'];
  return {
    levels: (row: Cut) => row.groups.flatMap(({ net }) => cells(net, row.openInterest)),
    comparison: (first: Cut, last: Cut) => first.groups.flatMap(({ net }, i) => {
      const later = last.groups[i].net;
      const change = first.openInterest && last.openInterest
        ? format(points, (later / last.openInterest - net / first.openInterest) * 100) + ' pp' : '—';
      return [cells(net, first.openInterest).join(' '), cells(later, last.openInterest).join(' '),
        format(signed, later - net) + ' ' + change];
    })
  };
}

test('Futures compares two actual dates within the selected contract, in either selection order', async ({ page }) => {
  await page.goto('/en/capital/');
  await page.getByRole('button', { name: 'Currency futures', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Currency futures', exact: true });
  const currency = dialog.getByRole('combobox', { name: 'Currency', exact: true });
  const primary = dialog.getByRole('combobox', { name: 'Report date', exact: true });
  const comparison = dialog.getByRole('combobox', { name: 'Comparison date', exact: true });
  const comparisonTable = dialog.getByRole('table', { name: 'Net position comparison' });
  const primaryCells = dialog.getByRole('table', { name: 'Net positions by group' }).getByRole('cell');
  const { levels, comparison: compare } = amounts('en-GB');
  const firstEuro = cut('EUR', earliest);
  const lastEuro = cut('EUR', latest);
  const firstYen = cut('JPY', earliest);
  const lastYen = cut('JPY', latest);
  const euroComparison = compare(firstEuro, lastEuro);

  await expect(comparison).toHaveValue('');
  await expect(comparisonTable).toHaveCount(0);
  await expect(primaryCells).toHaveText(levels(lastEuro));
  const options = comparison.getByRole('option');
  await expect(options).toHaveCount(10);
  await expect(options).toHaveText(['No comparison', ...dates.filter(date => date !== latest).map(date => formatDate('en-GB', date))]);
  await comparison.selectOption(earliest);
  await expect(comparisonTable.getByRole('columnheader')).toHaveText([
    'Group', formatDate('en-GB', earliest), formatDate('en-GB', latest), 'Change'
  ]);
  await expect(comparisonTable.getByRole('cell')).toHaveText(euroComparison);
  await expect(primaryCells).toHaveText(levels(lastEuro));

  await primary.selectOption(earliest);
  await expect(comparison).toHaveValue('');
  await expect(comparisonTable).toHaveCount(0);
  await comparison.selectOption(latest);
  await expect(comparisonTable.getByRole('cell')).toHaveText(euroComparison);
  await expect(primaryCells).toHaveText(levels(firstEuro));

  await currency.selectOption('JPY');
  await expect(primary).toHaveValue(earliest);
  await expect(comparison).toHaveValue(latest);
  await expect(dialog).toContainText(`Open interest: ${firstYen.openInterest.toLocaleString('en-GB')} contracts`);
  await expect(comparisonTable.getByRole('cell')).toHaveText(compare(firstYen, lastYen));

  await comparison.selectOption('');
  await expect(comparisonTable).toHaveCount(0);
  await expect(primary).toHaveValue(earliest);
  await expect(currency).toHaveValue('JPY');
  await expect(primaryCells).toHaveText(levels(firstYen));
});

test('Capital opens the CFTC edition at the latest euro report', async ({ page }) => {
  await page.goto('/en/capital/');
  await page.getByRole('button', { name: 'Currency futures', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Currency futures', exact: true });
  await expect(dialog.getByRole('combobox', { name: 'Currency', exact: true })).toHaveValue('EUR');
  await expect(dialog.getByRole('combobox', { name: 'Report date', exact: true })).toHaveValue(latest);
  await expect(dialog).toContainText('Futures positioning');
  await expect(dialog).toContainText('not the release date');
  await expect(dialog).toContainText('EUR · CME · CFTC 099741');
  const euro = cut('EUR', latest);
  await expect(dialog).toContainText(`Open interest: ${euro.openInterest.toLocaleString('en-GB')} contracts`);
  const table = dialog.getByRole('table', { name: 'Net positions by group' });
  await expect(table.getByRole('columnheader')).toHaveText(['Group', 'Net (contracts)', '% of open interest']);
  await expect(table.getByRole('rowheader')).toHaveText([
    'Dealers', 'Asset managers', 'Leveraged funds', 'Other reportables', 'Non-reportables'
  ]);
  await expect(table.getByRole('cell')).toHaveText(amounts('en-GB').levels(euro));
  await expect(dialog.getByRole('link', { name: 'CFTC TFF – Futures Only' }))
    .toHaveAttribute('href', 'https://publicreporting.cftc.gov/d/gpe5-46if');
  await expect(dialog).toContainText('Calculations by MundiFlux');
  await expect(dialog).toContainText('not capital flows, USD amounts or investment advice');
  await dialog.getByText('How to read the positions', { exact: true }).click();
  await expect(dialog.getByText('Data accessed on ' + formatDate('en-GB', edition.accessed) + '.')).toBeVisible();
  await expect(dialog.getByText(`${formatDate('en-GB', earliest)} – ${formatDate('en-GB', latest)} · 10 reports, 7 CME contracts.`)).toBeVisible();
  await expect(dialog.getByText(/Reportable spreading positions count equally on both sides/)).toBeVisible();
  await expect(dialog.getByText(/Non-reportable positions are calculated as the remainder/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL('/en/capital/');
});

test('the Spanish mobile consultation selects only actual cuts and keeps the chosen contract', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/es/capital/');
  await page.getByRole('button', { name: 'Futuros de divisas', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Futuros de divisas', exact: true });
  const currency = dialog.getByRole('combobox', { name: 'Divisa', exact: true });
  const date = dialog.getByRole('combobox', { name: 'Fecha de corte', exact: true });
  await expect(currency.getByRole('option')).toHaveCount(7);
  expect(await currency.locator('option').evaluateAll(options => options.map(option => option.getAttribute('value')).sort()))
    .toEqual(['AUD', 'CAD', 'CHF', 'EUR', 'GBP', 'JPY', 'NZD']);
  const options = date.getByRole('option');
  await expect(options).toHaveCount(10);
  await expect(options).toHaveText(dates.map(date => formatDate('es-ES', date)));
  expect(await options.evaluateAll(options => options.map(option => option.getAttribute('value')))).toEqual(dates);
  await expect(dialog.locator('button[aria-haspopup="dialog"], input[type=date]')).toHaveCount(0);
  const current = cut('JPY', latest);
  const earlier = cut('JPY', earliest);
  await currency.selectOption('JPY');
  await expect(date).toHaveValue(latest);
  await expect(dialog).toContainText(`Interés abierto: ${current.openInterest.toLocaleString('es-ES')} contratos`);
  await date.selectOption(earliest);
  await expect(currency).toHaveValue('JPY');
  await expect(dialog).toContainText('JPY · CME · CFTC 097741');
  await expect(dialog).toContainText(`Interés abierto: ${earlier.openInterest.toLocaleString('es-ES')} contratos`);
  const table = dialog.getByRole('table', { name: 'Posiciones netas por grupo' });
  await expect(table.getByRole('cell')).toHaveText(amounts('es-ES').levels(earlier));
  expect(await table.getByRole('rowheader', { name: 'Intermediarios' }).evaluate(header => {
    const range = document.createRange();
    range.selectNodeContents(header);
    return range.getClientRects().length;
  })).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await table.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.getByText('Cómo leer las posiciones', { exact: true }).click();
  await expect(dialog.getByText('Datos consultados el ' + formatDate('es-ES', edition.accessed) + '.')).toBeVisible();
  await expect(dialog.getByText(`${formatDate('es-ES', earliest)} – ${formatDate('es-ES', latest)} · 10 cortes, 7 contratos del CME.`)).toBeVisible();
  await expect(dialog).toContainText('no es la fecha de publicación');
  await expect(page).toHaveURL('/es/capital/');
});

const futuresTableCopy = {
  es: {
    title: 'Futuros de divisas', table: 'Posiciones netas por grupo', group: 'Gestores de activos', locale: 'es-ES',
    primary: 'Fecha de corte', comparison: 'Fecha de comparación', netTable: 'Comparación de posiciones netas', change: 'Cambio',
    theme: 'Cambiar tema'
  },
  en: {
    title: 'Currency futures', table: 'Net positions by group', group: 'Asset managers', locale: 'en-GB',
    primary: 'Report date', comparison: 'Comparison date', netTable: 'Net position comparison', change: 'Change',
    theme: 'Change theme'
  }
};

for (const [language, copy] of Object.entries(futuresTableCopy)) {
  test(`${language}: futures comparison reflows at 320 CSS px with 200% text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto(`/${language}/capital/`);
    const theme = page.getByRole('button', { name: copy.theme, exact: true });
    const dark = language === 'es';
    if ((await theme.getAttribute('aria-pressed') === 'true') !== dark) await theme.click();
    await expect(theme).toHaveAttribute('aria-pressed', String(dark));
    const trigger = page.getByRole('button', { name: copy.title, exact: true });
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog', { name: copy.title, exact: true });
    const comparison = dialog.getByRole('combobox', { name: copy.comparison, exact: true });
    await dialog.getByRole('combobox', { name: copy.primary, exact: true }).press('Tab');
    await expect(comparison).toBeFocused();
    await comparison.selectOption(earliest);
    const table = dialog.getByRole('table', { name: copy.netTable });
    await expect(table.getByRole('columnheader')).toHaveText([
      language === 'es' ? 'Grupo' : 'Group', formatDate(copy.locale, earliest), formatDate(copy.locale, latest), copy.change
    ]);
    const euro = amounts(copy.locale).comparison(cut('EUR', earliest), cut('EUR', latest));
    await expect(table.getByRole('row').filter({ hasText: copy.group }).getByRole('cell')).toHaveText(euro.slice(3, 6));

    await page.locator('html').evaluate(html => { html.style.fontSize = '40px'; });
    await page.evaluate(() => document.fonts.ready);
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), 'dialog horizontal overflow').toBe(0);
    expect(await table.evaluate(el => el.scrollWidth - el.clientWidth), 'comparison horizontal overflow').toBe(0);
    const clipped = await table.getByRole('cell').evaluateAll(cells => cells.flatMap(cell => {
      const bounds = cell.getBoundingClientRect();
      const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      const amounts: string[] = [];
      for (let node = text.nextNode(); node; node = text.nextNode()) {
        if (!/\d/u.test(node.textContent ?? '')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const [rect, ...rest] = Array.from(range.getClientRects()).filter(rect => rect.width > 0);
        if (!rect || rest.length || rect.left < bounds.left - .5 || rect.right > bounds.right + .5) {
          amounts.push(node.textContent ?? '');
        }
      }
      return amounts;
    }));
    expect(clipped).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test(`${language}: adjacent futures amounts stay readable at 320 CSS px with enlarged text`, async ({ page }) => {
    // 320 CSS px also exercises reflow from a 1280 px viewport at 400% zoom.
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto(`/${language}/capital/`);
    const trigger = page.getByRole('button', { name: copy.title, exact: true });
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog', { name: copy.title, exact: true });
    const table = dialog.getByRole('table', { name: copy.table });
    const cells = table.getByRole('row').filter({ hasText: copy.group }).getByRole('cell');
    await expect(cells).toHaveText(amounts(copy.locale).levels(cut('EUR', latest)).slice(2, 4));

    for (const size of [20, 40]) {
      await test.step(`root text at ${size}px`, async () => {
        await page.locator('html').evaluate((html, fontSize) => { html.style.fontSize = `${fontSize}px`; }, size);
        await page.evaluate(() => document.fonts.ready);
        const overflow = await table.evaluate(element => {
          return Array.from(element.querySelectorAll('tbody td')).flatMap(cell => {
            const range = document.createRange();
            const amount = cell.querySelector('strong') ?? cell;
            range.selectNodeContents(amount);
            const fragments = range.getClientRects();
            const text = range.getBoundingClientRect();
            const bounds = cell.getBoundingClientRect();
            return fragments.length === 1 && text.width > 0 && text.left >= bounds.left - .5 && text.right <= bounds.right + .5
              ? [] : [{ amount: amount.textContent?.trim(), text: [text.left, text.right], cell: [bounds.left, bounds.right] }];
          });
        });
        expect.soft(overflow, 'rendered amounts extending beyond their own cells').toEqual([]);
        expect.soft(await dialog.evaluate(element => element.scrollWidth - element.clientWidth), 'dialog horizontal overflow').toBe(0);
        if (size === 20) {
          const widths = await table.evaluate(element => ({
            table: element.getBoundingClientRect().width, available: element.parentElement!.clientWidth
          }));
          expect.soft(widths.table, 'all columns visible with 20px root text').toBeLessThanOrEqual(widths.available + .5);
        }
      });
    }

    const positions = dialog.getByRole('region', { name: copy.table });
    await dialog.getByRole('combobox', { name: copy.comparison, exact: true }).press('Tab');
    await expect(positions).toBeFocused();
    expect(await positions.evaluate(element => element.scrollWidth - element.clientWidth),
      'both values reflow without needing horizontal scrolling').toBe(0);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });
}
