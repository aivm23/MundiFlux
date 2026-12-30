import { readFileSync } from 'node:fs';
import { expect, test, type Locator } from '@playwright/test';
import type { TreasuryData } from '../src/lib/treasuryData.ts';
import { chooseObservation } from './observation.ts';

// Read the build input directly, without importing the page's projection reader or calculations.
const { through, data, accessed } = JSON.parse(readFileSync(new URL('../src/lib/markets/treasury.json', import.meta.url), 'utf8'));
const { curves, realCurves }: TreasuryData = JSON.parse(data);
const sessions = curves.map(({ date, bp }, i) => ({ date, nominal: bp, real: realCurves[i] }));
const [first, second] = sessions;
const latest = sessions.at(-1)!;
const decemberStart = sessions.find(({ date }) => date === '2026-12-01')!;
const decemberEnd = sessions.find(({ date }) => date === '2026-12-24')!;
type Session = typeof latest;
const tenYear = 11;
const fiveYear = 9;
const threeMonth = 3;
const spreadTerms = [7, threeMonth];

function day(date: string, lang: 'es' | 'en') {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(date));
}

function percent(value: number | null, lang: 'es' | 'en') {
  if (value === null) return '—';
  return new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2
  }).format(value / 10000);
}

function signed(value: number, lang: 'es' | 'en') {
  return new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-GB', { signDisplay: 'exceptZero' })
    .format(value).replace('-', '−');
}

function basisPoints(value: number, lang: 'es' | 'en') {
  return `${signed(value, lang)} ${lang === 'es' ? 'pb' : 'bp'}`;
}

function levels({ nominal, real }: Session, i: number) {
  return [nominal[i], real[i], real[i] === null ? null : nominal[i] - real[i]];
}

function comparisonAmounts(primary: Session, compared: Session, i: number, lang: 'es' | 'en') {
  const comparedLevels = levels(compared, i);
  return levels(primary, i).flatMap((value, j) => {
    const other = comparedLevels[j];
    const delta = value === null || other === null ? '—' : basisPoints(primary.date < compared.date ? other - value : value - other, lang);
    return [percent(value, lang), percent(other, lang), delta];
  });
}

async function expectQuote(quote: Locator, term: string, bp: number, lang: 'es' | 'en') {
  await expect(quote.locator('strong')).toHaveText(term);
  await expect(quote.locator('b')).toHaveText(percent(bp, lang));
}

async function expectNominalComparison(row: Locator, primary: Session, compared: Session, lang: 'es' | 'en') {
  const cell = row.locator('td:nth-child(3)');
  await expect(cell.locator('.sr')).toHaveText([`${day(primary.date, lang)}:`, `${day(compared.date, lang)}:`]);
  const values = await cell.evaluate(td => [td, td.querySelector('.compared')!].map(el => [...el.childNodes]
    .filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim()));
  expect(values).toEqual([percent(primary.nominal[tenYear], lang), percent(compared.nominal[tenYear], lang)]);
}

async function expectSpreads(region: Locator, lang: 'es' | 'en', later: Session, earlier?: Session) {
  const rows = region.locator('.spread');
  await expect(rows.locator('dt')).toHaveText((lang === 'es' ? ['2 años', '3 meses'] : ['2 years', '3 months'])
    .map(term => `${lang === 'es' ? '10 años' : '10 years'} − ${term}`));
  for (const [i, short] of spreadTerms.entries()) {
    const value = later.nominal[tenYear] - later.nominal[short];
    const earlierValue = earlier && earlier.nominal[tenYear] - earlier.nominal[short];
    await expect(rows.nth(i).locator('time')).toHaveText(earlier ? [day(earlier.date, lang), day(later.date, lang)] : [day(later.date, lang)]);
    await expect(rows.nth(i).locator('strong')).toHaveText((earlierValue === undefined ? [value] : [earlierValue, value, value - earlierValue])
      .map(bp => basisPoints(bp, lang)));
  }
}

test('Liquidity shares the toolbar, language, theme and methodology with Capital and FX', async ({ page }) => {
  await page.goto('/es/capital/');
  const nav = page.getByRole('navigation');
  await expect(nav.getByRole('link')).toHaveText(['Divisas', 'Capital', 'Liquidez']);
  await expect(page.getByRole('slider')).toBeVisible();
  await page.getByRole('button', { name: 'Cambiar tema' }).click();
  await nav.getByText('Liquidez').click();
  await expect(page).toHaveURL('/es/liquidity/');
  await expect(nav.locator('[aria-current=page]')).toHaveText('Liquidez');
  await expect(page.getByRole('button', { name: 'Cambiar tema' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Tesoro de EE. UU. · CMT', exact: true })).toHaveAttribute('href', /type=daily_treasury_yield_curve/);
  await page.getByRole('button', { name: 'Metodología' }).click();
  await expect(page.getByRole('dialog')).toContainText('liquidez mundial');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL('/en/liquidity/');
  await expect(page).toHaveTitle('US Treasury yield curve | MundiFlux');
  await expect(nav.locator('[aria-current=page]')).toHaveText('Liquidity');
  await expectQuote(page.locator('.quote'), '10 years', latest.nominal[tenYear], 'en');
  await nav.getByText('Currencies').click();
  await expect(nav.locator('[aria-current=page]')).toHaveText('Currencies');
  await expect(nav.getByText('Liquidity')).toHaveAttribute('href', '/en/liquidity/');
  await expect(page.getByRole('button', { name: 'Share' })).toBeEnabled();
});

test('the curve and table track the same maturity and trading session', async ({ page }) => {
  await page.goto('/es/liquidity/');
  const slider = page.getByRole('slider', { name: 'Sesión' });
  const quote = page.locator('.quote');
  await expect(slider).toHaveAttribute('aria-valuetext', `${day(latest.date, 'es')} · 10 años: ${percent(latest.nominal[tenYear], 'es')}`);
  await expectQuote(quote, '10 años', latest.nominal[tenYear], 'es');
  const table = page.getByRole('table');
  await table.getByRole('button', { name: '1,5 meses' }).press('Enter');
  await expectQuote(quote, '1,5 meses', latest.nominal[1], 'es');
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', `${day(first.date, 'es')} · 1,5 meses: ${percent(first.nominal[1], 'es')}`);
  await expectQuote(quote, '1,5 meses', first.nominal[1], 'es');
  await expect(page.getByRole('button', { name: 'Sesión anterior' })).toBeDisabled();
  await page.getByRole('button', { name: 'Sesión siguiente' }).click();
  await expect(slider).toHaveAttribute('aria-valuetext', `${day(second.date, 'es')} · 1,5 meses: ${percent(second.nominal[1], 'es')}`);
  await expect(table.getByRole('row').filter({ hasText: '1,5 meses' }).locator('td').last()).toHaveText(percent(second.nominal[1], 'es'));
  const plot = page.locator('.plot svg');
  await plot.click({ position: { x: 2, y: 100 } });
  await expect(table.getByRole('button', { name: '1 mes', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expectQuote(quote, '1 mes', second.nominal[0], 'es');
  const x = Number(await plot.locator('circle').nth(tenYear).getAttribute('cx'));
  await plot.click({ position: { x, y: 100 } });
  await expect(table.getByRole('button', { name: '10 años', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expectQuote(quote, '10 años', second.nominal[tenYear], 'es');
});

test('comparing two December curves shows their exact signed changes and historical spreads at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/es/liquidity/');
  const slider = page.getByRole('slider', { name: 'Sesión' });
  await slider.fill(String(sessions.indexOf(decemberEnd)));
  const comparison = page.getByRole('button', { name: /^Fecha de comparación:/ });
  const table = page.getByRole('table');
  const plot = page.locator('.plot svg');
  const spreads = page.getByRole('region', { name: 'Diferenciales de la curva' });
  await expect(comparison).toHaveText('Sin comparación');
  await expect(plot.locator('polyline')).toHaveCount(1);
  await chooseObservation(comparison, decemberStart.date);
  await expect(plot.locator('polyline')).toHaveCount(2);
  await expect(plot.locator('polyline').last()).toHaveAttribute('stroke-dasharray', '7 5');
  await expect(plot.locator('line[stroke="var(--violet)"]')).toHaveCSS('stroke-dasharray', 'none');
  await expect(page.locator('.legend time')).toHaveText([day(decemberEnd.date, 'es'), day(decemberStart.date, 'es')]);
  const [newer, older] = (await plot.locator('polyline').evaluateAll(lines => lines.map(line => line.getAttribute('points')!)))
    .map(line => line.split(' ').map(point => Number(point.split(',')[1])));
  expect([newer.length, older.length]).toEqual([14, 14]);
  const changes = decemberEnd.nominal.map((bp, i) => bp - decemberStart.nominal[i]);
  // On the common y-axis, higher yields plot higher, and equal yields share a point.
  expect(newer.map((y, i) => Math.sign(older[i] - y))).toEqual(changes.map(Math.sign));
  await expect(table.locator('tbody td:last-child')).toHaveText(changes.map(bp => signed(bp, 'es')));
  const tenYears = table.getByRole('row').filter({ has: page.getByRole('button', { name: '10 años', exact: true }) });
  await expectNominalComparison(tenYears, decemberEnd, decemberStart, 'es');
  await expectSpreads(spreads, 'es', decemberEnd, decemberStart);
  await expect(page.getByText(`${day(decemberEnd.date, 'es')} − ${day(decemberStart.date, 'es')}`, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  // Equal dates produce zero, and the comparison can be removed without moving the primary date.
  await chooseObservation(comparison, decemberEnd.date);
  await expect(table.locator('tbody td:last-child')).toHaveText(Array(14).fill('0'));
  await page.getByRole('button', { name: 'Quitar comparación' }).click();
  await expect(plot.locator('polyline')).toHaveCount(1);
  await expect(table.getByRole('columnheader', { name: 'Δ pb' })).toHaveCount(0);
  await expect(slider).toHaveAttribute('aria-valuetext', `${day(decemberEnd.date, 'es')} · 10 años: ${percent(decemberEnd.nominal[tenYear], 'es')}`);
});

test('choosing a comparison later than the primary date keeps the chronological sign in English', async ({ page }) => {
  await page.goto('/en/liquidity/');
  const slider = page.getByRole('slider', { name: 'Session' });
  await slider.press('Home');
  const comparison = page.getByRole('button', { name: /^Comparison date:/ });
  await expect(comparison).toHaveText('No comparison');
  await chooseObservation(comparison, latest.date);
  await expect(page.locator('.legend time')).toHaveText([day(first.date, 'en'), day(latest.date, 'en')]);
  await expect(page.getByText(`${day(latest.date, 'en')} − ${day(first.date, 'en')}`, { exact: true })).toBeVisible();
  const table = page.getByRole('table');
  const tenYears = table.getByRole('row').filter({ has: page.getByRole('button', { name: '10 years', exact: true }) });
  await expectNominalComparison(tenYears, first, latest, 'en');
  await expect(tenYears.locator('td').last()).toHaveText(signed(latest.nominal[tenYear] - first.nominal[tenYear], 'en'));
  await expectSpreads(page.getByRole('region', { name: 'Curve spreads' }), 'en', latest, first);
});

test('the mini-lines and session marker span the same edition range', async ({ page }) => {
  await page.goto('/en/liquidity/');
  const slider = page.getByRole('slider', { name: 'Session' });
  const mini = page.getByRole('table').locator('tbody tr').nth(tenYear).locator('svg');
  const points = (await mini.locator('polyline').getAttribute('points'))!.split(' ').map(point => point.split(',').map(Number));
  const finalIndex = sessions.length - 1;
  const mid = Math.floor(finalIndex / 2);
  expect(points).toHaveLength(sessions.length);
  expect(points[0][0]).toBe(0);
  expect(points[mid][0]).toBeCloseTo(85 * mid / finalIndex);
  expect(points[finalIndex][0]).toBe(85);
  expect(Math.min(...points.map(([, y]) => y))).toBe(3);
  expect(Math.max(...points.map(([, y]) => y))).toBe(21);
  await expect(mini.locator('path')).toHaveAttribute('d', 'M85 0v24');
  await slider.press('ArrowLeft');
  await expect(mini.locator('path')).toHaveAttribute('d', `M${points[finalIndex - 1][0]} 0v24`);
  await slider.press('Home');
  await expect(mini.locator('path')).toHaveAttribute('d', 'M0 0v24');
});

test('both static pages expose all 14 maturities and the latest date at 320 px without JS', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 680 } });
  for (const lang of ['es', 'en'] as const) {
    const path = `/${lang}/liquidity/`;
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', path);
    await expect(page.locator('.asof time')).toHaveAttribute('datetime', through);
    const rows = page.getByRole('table').locator('tbody tr');
    await expect(rows).toHaveCount(14);
    await expect(rows.last().locator('th')).toHaveText(lang === 'es' ? '30 años' : '30 years');
    await expect(rows.last().locator('td').last()).toHaveText(percent(latest.nominal[13], lang));
    await expectSpreads(page.getByRole('region', { name: lang === 'es' ? 'Diferenciales de la curva' : 'Curve spreads' }), lang, latest);
    await expect(page.getByRole('combobox')).toHaveCount(0);
    await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await page.close();
});

test('the two dates share an axis and show the exact 10-year nominal, real and compensation changes at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const unexpectedRequests: string[] = [];
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:4173\/)|\/(?:treasury\.json|treasury-real-\d{4}\.csv)(?:[?#]|$)/, route => {
    unexpectedRequests.push(route.request().url());
    return route.abort();
  });
  await page.goto('/es/liquidity/');
  await chooseObservation(page.getByRole('button', { name: /^Fecha de comparación:/ }), first.date);
  const reading = page.getByRole('region', { name: 'Lectura a 10 años' });
  await expect(reading.locator('.yield-head time')).toHaveText([day(latest.date, 'es'), day(first.date, 'es')]);
  await expect(reading.locator('dt')).toHaveText(['Nominal', 'Real (TIPS)', 'Compensación por inflación']);
  await expect(reading).toContainText(/nominal menos el real.*primas de riesgo y liquidez.*No es una previsión exacta de inflación/s);
  await expect(reading.locator('.amount')).toHaveText(comparisonAmounts(latest, first, tenYear, 'es'));
  await expect(page.locator('.legend')).toContainText(/Nominal.*círculos.*Real \(TIPS\).*rombos/s);

  const plot = page.locator('.plot svg');
  const nominal = plot.locator('polyline');
  const real = plot.locator('.real-yields');
  await expect(nominal).toHaveCount(2);
  await expect(real).toHaveCount(2);
  for (const [i, session] of [latest, first].entries()) {
    const points = (await nominal.nth(i).getAttribute('points'))!.split(' ').map(point => point.split(',').map(Number));
    const markers = real.nth(i).locator('polygon');
    await expect(markers).toHaveCount(5);
    const realPoints = await markers.evaluateAll(nodes => nodes.map(node => {
      const [, x, y] = /^translate\((\S+) (\S+)\)$/.exec(node.getAttribute('transform')!)!;
      return [Number(x), Number(y)];
    }));
    expect(realPoints.map(([x]) => x)).toEqual(points.slice(fiveYear).map(([x]) => x));
    // Calibrate with two different nominal levels; both curves use the same basis points per pixel.
    const low = session.nominal.indexOf(Math.min(...session.nominal));
    const high = session.nominal.indexOf(Math.max(...session.nominal));
    const bpPerPixel = (session.nominal[high] - session.nominal[low]) / (points[high][1] - points[low][1]);
    expect((points[tenYear][1] - realPoints[tenYear - fiveYear][1]) * bpPerPixel).toBeCloseTo(session.nominal[tenYear] - session.real[tenYear]!);
    const line = (await real.nth(i).locator('path').getAttribute('d'))!.trim().split(/\s+/);
    expect(line).toEqual(realPoints.map(([x, y], n) => `${n ? 'L' : 'M'}${x},${y}`));
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  // Changing text size alone must reflow the axes without clipping a yield or overlapping labels.
  await expect.poll(() => plot.evaluate(svg => {
    const box = svg.getBoundingClientRect();
    const labels = [...svg.querySelectorAll('text')].map(text => text.getBoundingClientRect());
    return labels.length > 0 && labels.every((r, i) =>
      r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom &&
      labels.slice(i + 1).every(b => b.left >= r.right || b.right <= r.left || b.top >= r.bottom || b.bottom <= r.top));
  })).toBe(true);
  const amounts = reading.locator('.amount');
  expect(await reading.evaluate(el => el.scrollWidth === el.clientWidth)).toBe(true);
  expect(await amounts.evaluateAll(cells => cells.filter(cell => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    const bounds = cell.closest('dd')!.getBoundingClientRect();
    const rects = Array.from(range.getClientRects());
    return !rects.length || rects.some(rect => rect.left < bounds.left - 1 || rect.right > bounds.right + 1);
  }).map(cell => cell.textContent))).toEqual([]);
  expect(unexpectedRequests).toEqual([]);
});

test('plot preview and keyboard selection use the same maturity without filling missing short-term yields', async ({ page }) => {
  await page.goto('/en/liquidity/');
  const table = page.getByRole('table');
  const tenYears = table.getByRole('button', { name: '10 years', exact: true });
  const plot = page.locator('.plot svg');
  const x = Number(await plot.locator('circle').nth(fiveYear).getAttribute('cx'));
  await plot.hover({ position: { x, y: 80 } });
  await expect(page.getByRole('region', { name: '5 years: yield breakdown' }).locator('.amount')).toHaveText(levels(latest, fiveYear).map(v => percent(v, 'en')));
  await expect(tenYears).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('heading', { level: 1 }).hover();
  await expect(page.getByRole('region', { name: '10 years: yield breakdown' })).toBeVisible();

  await chooseObservation(page.getByRole('button', { name: /^Comparison date:/ }), first.date);
  const shortTerm = table.getByRole('button', { name: '3 months', exact: true });
  await shortTerm.press('Enter');
  await expect(shortTerm).toHaveAttribute('aria-pressed', 'true');
  await expect(tenYears).toHaveAttribute('aria-pressed', 'false');
  const reading = page.getByRole('region', { name: '3 months: yield breakdown' });
  await expect(reading.locator('.amount')).toHaveText([
    percent(latest.nominal[threeMonth], 'en'), percent(first.nominal[threeMonth], 'en'), basisPoints(latest.nominal[threeMonth] - first.nominal[threeMonth], 'en'),
    '—', '—', '—', '—', '—', '—'
  ]);
  await expect(reading).toContainText('The Treasury does not publish a real yield for this maturity.');
});

test('reversing dates reverses the displayed levels, not the sign, and removal preserves the selected session', async ({ page }) => {
  await page.goto('/en/liquidity/');
  const slider = page.getByRole('slider', { name: 'Session' });
  await slider.press('Home');
  const comparison = page.getByRole('button', { name: /^Comparison date:/ });
  await chooseObservation(comparison, latest.date);
  const reading = page.getByRole('region', { name: '10 years: yield breakdown' });
  await expect(reading.locator('.yield-head time')).toHaveText([day(first.date, 'en'), day(latest.date, 'en')]);
  await expect(reading.locator('.amount')).toHaveText(comparisonAmounts(first, latest, tenYear, 'en'));
  await chooseObservation(comparison, first.date);
  await expect(reading.locator('.amount')).toHaveText(comparisonAmounts(first, first, tenYear, 'en'));
  await page.getByRole('button', { name: 'Remove comparison' }).click();
  await expect(reading.locator('.yield-head time')).toHaveText([day(first.date, 'en')]);
  await expect(reading.locator('.amount')).toHaveText(levels(first, tenYear).map(v => percent(v, 'en')));
  await expect(page.locator('.plot .real-yields')).toHaveCount(1);
  await expect(slider).toHaveAttribute('aria-valuetext', `${day(first.date, 'en')} · 10 years: ${percent(first.nominal[tenYear], 'en')}`);
});

test('the five matched terms, source attribution and method are readable in both languages without JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 680 } });
  for (const lang of ['es', 'en'] as const) {
    await page.goto(`/${lang}/liquidity/`);
    const es = lang === 'es';
    const fixed = page.getByRole('region', { name: es ? 'Rendimientos en los plazos comunes' : 'Yields at the common maturities' });
    await expect(fixed.locator('time')).toHaveAttribute('datetime', through);
    await expect(fixed.locator('dt')).toHaveText([5, 7, 10, 20, 30].map(term => `${term} ${es ? 'años' : 'years'}`));
    await expect(fixed.locator('.amount')).toHaveText([9, 10, 11, 12, 13].flatMap(i => levels(latest, i).map(v => percent(v, lang))));
    await page.getByText(es ? 'Datos de la fuente' : 'Source details', { exact: true }).click();
    const details = page.locator('details.snapshot');
    await expect(details.locator('time')).toHaveText([day(first.date, lang), day(through, lang), day(accessed, lang)]);
    expect(await details.locator('time').evaluateAll(nodes => nodes.map(node => node.getAttribute('datetime')))).toEqual([first.date, through, accessed]);
    await expect(details).toContainText(es
      ? `${sessions.length} sesiones diarias, 14 vencimientos nominales y 5 plazos comunes con la curva real.`
      : `${sessions.length} daily sessions, 14 maturities on the nominal curve and 5 common maturities with the real curve.`);
    const accessLabel = es ? 'Acceso a la fuente:' : 'Source accessed:';
    await expect(details.locator('p').filter({ hasText: accessLabel })).toHaveText(
      `${accessLabel} ${day(accessed, lang)}. ${es ? 'No es una fecha de publicación.' : 'This is not a release date.'}`);
    const year = through.slice(0, 4);
    const treasuryUrl = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView';
    await expect(page.getByRole('link', { name: es ? 'Tesoro de EE. UU. · CMT' : 'US Treasury · CMT', exact: true }))
      .toHaveAttribute('href', `${treasuryUrl}?type=daily_treasury_yield_curve&field_tdr_date_value=${year}`);
    await expect(page.getByRole('link', { name: es ? 'Rendimientos reales (TIPS)' : 'Real yields (TIPS)', exact: true }))
      .toHaveAttribute('href', `${treasuryUrl}?type=daily_treasury_real_yield_curve&field_tdr_date_value=${year}`);
    for (const earlierYear of new Set(sessions.map(({ date }) => date.slice(0, 4)).filter(value => value !== year))) {
      await expect(details.getByRole('link', { name: `Nominal · ${earlierYear}`, exact: true }))
        .toHaveAttribute('href', `${treasuryUrl}?type=daily_treasury_yield_curve&field_tdr_date_value=${earlierYear}`);
      await expect(details.getByRole('link', { name: `Real (TIPS) · ${earlierYear}`, exact: true }))
        .toHaveAttribute('href', `${treasuryUrl}?type=daily_treasury_real_yield_curve&field_tdr_date_value=${earlierYear}`);
    }
    await expect(details.getByRole('link', { name: 'CC0 1.0 · 015-DO-020' })).toHaveAttribute('href',
      'https://catalog.data.gov/dataset/interest-rate-statistics-daily-treasury-yield-curve-rates');
    await expect(details.getByRole('link', { name: 'CC0 1.0 · 015-DO-036' })).toHaveAttribute('href',
      'https://catalog.data.gov/dataset/daily-treasury-real-yield-curve-rates');
    await expect(details).toContainText(es
      ? 'CC0 cubre solo estas curvas nominal y real; no se extiende al TIC ni al contenido del sitio del Tesoro.'
      : 'CC0 covers these nominal and real yield curves only; it does not extend to TIC or the Treasury website content.');
    const method = page.locator('noscript details');
    await method.locator('summary').click();
    await expect(method).toContainText(es ? 'primas de riesgo y liquidez' : 'risk and liquidity premiums');
    await expect(method).toContainText(es ? 'No es una previsión exacta de inflación.' : 'It is not an exact inflation forecast.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await page.close();
});
