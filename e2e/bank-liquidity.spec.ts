import { expect, test } from '@playwright/test';
import type { RateSnapshot, readBalances } from '../src/lib/eurosystemData.ts';
import balanceProjection from '../src/lib/markets/balances.json' with { type: 'json' };
import rateProjection from '../src/lib/markets/rates.json' with { type: 'json' };
import { chooseObservation } from './observation.ts';

const balances: ReturnType<typeof readBalances> = JSON.parse(balanceProjection.data);
const ratesSnapshot: RateSnapshot = JSON.parse(rateProjection.data);
const firstBalance = balances[0];
const latestBalance = balances.at(-1)!;
const februaryDate = '2026-02-24';
const previousRateDate = '2026-12-22';
const holiday = '2026-04-03';
const dateText = (iso: string, locale = 'es-ES') => new Intl.DateTimeFormat(locale, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
}).format(new Date(iso));
const amount = (n: number, locale = 'es-ES') => n.toLocaleString(locale);
const componentTotal = (row: typeof firstBalance) =>
  row.currentAccounts + row.depositFacility - (row.reserveRequirements + row.marginalLendingFacility);

function rateTexts(date: string, locale = 'es-ES') {
  const [, deposit] = ratesSnapshot.depositFacility.filter(([from]) => from <= date).at(-1)!;
  const estr = ratesSnapshot.estr.find(([reference]) => reference === date)?.[1];
  const noData = locale === 'es-ES' ? 'Sin dato' : 'No data';
  const percent = (rate: string) => (Number(rate) / 100).toLocaleString(locale, {
    style: 'percent', minimumFractionDigits: 3, maximumFractionDigits: 3
  });
  const bp = ((Number(estr) - Number(deposit)) * 100).toLocaleString(locale, {
    minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero'
  }).replace('-', '−');
  return [estr === undefined ? noData : percent(estr), percent(deposit),
    estr === undefined ? noData : `${bp} ${locale === 'es-ES' ? 'pb' : 'bp'}`];
}

test('at 320 px the ECB consultation shows the latest date, exact amounts and official curve', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/es/liquidity/');
  const trigger = page.getByRole('button', { name: 'Liquidez bancaria', exact: true });
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Liquidez bancaria' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(dialog).toContainText(/zona del euro.*saldos diarios.*no.*flujos.*liquidez mundial/is);
  await expect(dialog.getByRole('link', { name: 'Banco Central Europeo' })).toHaveAttribute('href',
    'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/minimum_reserves/html/index.en.html');

  const session = dialog.getByRole('button', { name: /^Sesión:/ });
  const latestText = dateText(balanceProjection.through);
  await expect(session).toHaveText(latestText);
  const sheet = dialog.getByRole('table', { name: `Saldos de la sesión: ${latestText}`, exact: true });
  await expect(sheet.getByRole('columnheader', { name: 'Millones de euros' })).toBeVisible();
  await expect(sheet.getByRole('cell')).toHaveText([
    latestBalance.excessLiquidity, latestBalance.currentAccounts, latestBalance.reserveRequirements,
    latestBalance.depositFacility, latestBalance.marginalLendingFacility, componentTotal(latestBalance)
  ].map(value => amount(value)));

  const curve = dialog.getByRole('img', { name: 'Evolución del exceso de liquidez publicado' });
  await expect(curve).toHaveAccessibleDescription(`${latestText}: ${amount(latestBalance.excessLiquidity)}. Millones de euros.`);
  await expect(dialog.locator('figure .dates time')).toHaveText([dateText(firstBalance.date), latestText]);
  await page.evaluate(() => document.fonts.ready);
  const geometry = await curve.evaluate(svg => {
    const figure = svg.closest('figure')!;
    const grid = svg.querySelector('path')!;
    const matrix = grid.getScreenCTM()!;
    const gridY = [0, grid.getTotalLength()].map(length => grid.getPointAtLength(length).matrixTransform(matrix).y);
    const labelY = Array.from(figure.querySelectorAll('.scale span'), label => {
      const text = document.createRange();
      text.selectNodeContents(label);
      const { top, bottom } = text.getBoundingClientRect();
      return (top + bottom) / 2;
    });
    const datesBottom = Math.max(...Array.from(figure.querySelectorAll('time'), date => date.getBoundingClientRect().bottom));
    return {
      height: svg.getBoundingClientRect().height,
      labelY,
      gridY,
      spaceBelowDates: figure.getBoundingClientRect().bottom - datesBottom
    };
  });
  expect(geometry.height).toBe(135);
  expect(geometry.labelY).toHaveLength(2);
  for (const [index, label] of geometry.labelY.entries()) {
    expect.soft(Math.abs(label - geometry.gridY[index]), `scale label ${index + 1} vs its grid line`).toBeLessThanOrEqual(2);
  }
  expect.soft(geometry.spaceBelowDates, 'space below the plot dates').toBeLessThanOrEqual(16);

  const points = (await curve.locator('polyline').getAttribute('points'))!.split(' ');
  expect(points).toHaveLength(balances.length);
  const marker = curve.locator('circle');
  const [latestX, latestY] = points.at(-1)!.split(',');
  await expect(marker).toHaveAttribute('cx', latestX);
  await expect(marker).toHaveAttribute('cy', latestY);

  await chooseObservation(session, februaryDate);
  const februaryIndex = balances.findIndex(row => row.date === februaryDate);
  const februaryBalance = balances[februaryIndex];
  expect(februaryBalance.excessLiquidity).not.toBe(componentTotal(februaryBalance));
  const februaryText = dateText(februaryDate);
  const february = dialog.getByRole('table', { name: `Saldos de la sesión: ${februaryText}`, exact: true });
  await expect(february.getByRole('row', { name: /Exceso de liquidez publicado/ }).getByRole('cell'))
    .toHaveText(amount(februaryBalance.excessLiquidity));
  await expect(february.getByRole('row', { name: /Comprobación con componentes/ }).getByRole('cell'))
    .toHaveText(amount(componentTotal(februaryBalance)));
  await expect(curve).toHaveAccessibleDescription(`${februaryText}: ${amount(februaryBalance.excessLiquidity)}. Millones de euros.`);
  const [februaryX, februaryY] = points[februaryIndex].split(',');
  await expect(marker).toHaveAttribute('cx', februaryX);
  await expect(marker).toHaveAttribute('cy', februaryY);
  await expect(dialog.getByText(/redondeados/)).toContainText(/no sustituye/);
  await expect(dialog.getByText(/^Último saldo disponible:/).locator('time')).toHaveAttribute('datetime', balanceProjection.through);
  await dialog.getByText('Datos de la fuente', { exact: true }).click();
  await expect(dialog.getByText(/^Consulta de los saldos al BCE:/).locator('time')).toHaveText(dateText(balanceProjection.accessed));
  await expect(dialog.getByText(/^Consulta de los tipos al BCE:/).locator('time')).toHaveText(dateText(rateProjection.accessed));
  await expect(dialog.getByText(/Última fecha de referencia del €STR:/).locator('time')).toHaveText(dateText(rateProjection.through));
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL('/es/liquidity/');
});

test('the English desktop consultation stays in Liquidity and preserves the first published date', async ({ page }) => {
  await page.goto('/en/liquidity/');
  await page.getByRole('button', { name: 'Bank liquidity', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Bank liquidity' });
  const locale = 'en-GB';
  await expect(dialog.getByText(/^Latest balance available:/).locator('time')).toHaveText(dateText(balanceProjection.through, locale));
  await expect(dialog.getByRole('link', { name: 'European Central Bank' })).toBeVisible();
  await expect(dialog).toContainText(/euro area.*daily balances.*not flows or global liquidity/is);
  const session = dialog.getByRole('button', { name: /^Session:/ });
  await chooseObservation(session, firstBalance.date);
  const firstText = dateText(firstBalance.date, locale);
  await expect(session).toHaveText(firstText);
  const sheet = dialog.getByRole('table', { name: `Session balances: ${firstText}`, exact: true });
  await expect(sheet.getByRole('columnheader', { name: 'Millions of euros' })).toBeVisible();
  await expect(sheet.getByRole('row', { name: /Published excess liquidity/ }).getByRole('cell'))
    .toHaveText(amount(firstBalance.excessLiquidity, locale));
  await expect(sheet.getByRole('rowheader')).toHaveText([
    'Published excess liquidity', 'Current accounts', 'Reserve requirements',
    'Deposit facility', 'Marginal lending facility', 'Check from components'
  ]);
  await expect(dialog.getByRole('img', { name: 'Published excess liquidity over time' }))
    .toHaveAccessibleDescription(`${firstText}: ${amount(firstBalance.excessLiquidity, locale)}. Millions of euros.`);
  const rates = dialog.getByRole('region', { name: 'Overnight rates' });
  await expect(rates.locator('time')).toHaveAttribute('datetime', firstBalance.date);
  expect(ratesSnapshot.estr.some(([date]) => date === firstBalance.date)).toBe(false);
  await expect(rates.locator('dd')).toHaveText(rateTexts(firstBalance.date, locale));
  await expect(rates).toContainText('No €STR is available for this reference date');
  await chooseObservation(session, previousRateDate);
  await expect(session).toHaveText(dateText(previousRateDate, locale));
  await expect(rates.locator('dd')).toHaveText(rateTexts(previousRateDate, locale));

  await dialog.getByText('Source details', { exact: true }).click();
  await expect(dialog.getByText(/^Balances accessed from the ECB:/).locator('time')).toHaveAttribute('datetime', balanceProjection.accessed);
  await expect(dialog.getByText(/^Rates accessed from the ECB:/).locator('time')).toHaveAttribute('datetime', rateProjection.accessed);
  await expect(dialog.getByText(/Latest €STR reference date:/).locator('time')).toHaveAttribute('datetime', rateProjection.through);
  await expect(dialog.getByText(/daily balances for the euro area banking system/).locator('time'))
    .toHaveText([firstText, dateText(balanceProjection.through, locale)]);
  await expect(dialog).toContainText('Source for the unmodified values: ECB statistics.');
  await expect(dialog).toContainText('The components check and spread are calculated by MundiFlux.');
  await expect(dialog.getByRole('link', { name: 'ECB deposit facility rate (DFR)' })).toHaveAttribute('href',
    'https://data.ecb.europa.eu/data/datasets/FM/FM.D.U2.EUR.4F.KR.DFR.LEV');
  await expect(dialog.getByRole('link', { name: 'ECB €STR', exact: true })).toHaveAttribute('href',
    'https://data.ecb.europa.eu/data/datasets/EST/EST.B.EU000A2X2A25.WT');
  await expect(dialog.getByRole('link', { name: '€STR disclaimer' })).toHaveAttribute('href',
    'https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_short-term_rate/html/index.en.html#disclaimer');
  await expect(dialog).not.toContainText(/Bundesbank|Local capture|Publication of the last €STR/);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('navigation').getByRole('link')).toHaveText(['Currencies', 'Capital', 'Liquidity']);
  await expect(page).toHaveURL('/en/liquidity/');
});

test('at 320 px the same session selects balances, rates and their signed spread', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const origins = new Set<string>();
  page.on('request', request => origins.add(new URL(request.url()).origin));
  await page.goto('/es/liquidity/');
  const theme = page.getByRole('button', { name: 'Cambiar tema' });
  if (await theme.getAttribute('aria-pressed') === 'true') await theme.click();
  await expect(theme).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Liquidez bancaria', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Liquidez bancaria' });
  const rates = dialog.getByRole('region', { name: 'Tipos a un día' });
  const session = dialog.getByRole('button', { name: /^Sesión:/ });
  await expect(session).toHaveCount(1);
  await expect(dialog.getByRole('table')).toHaveCount(1);
  await expect(dialog.getByRole('row', { name: /^Facilidad de depósito/ }).getByRole('cell'))
    .toHaveText(amount(latestBalance.depositFacility));
  if (latestBalance.date > rateProjection.through) {
    await expect(rates).toHaveCount(0);
    await chooseObservation(session, rateProjection.through);
  }
  await expect(rates.locator('time')).toHaveAttribute('datetime', rateProjection.through);
  await expect(rates.locator('time')).toHaveText(dateText(rateProjection.through));
  await expect(rates.locator('dt')).toHaveText(['€STR', 'Tipo de la facilidad de depósito (DFR)', '€STR − tipo de depósito']);
  await expect(rates.locator('dd')).toHaveText(rateTexts(rateProjection.through));

  await chooseObservation(session, previousRateDate);
  await expect(rates.locator('time')).toHaveAttribute('datetime', previousRateDate);
  await expect(rates.locator('dd')).toHaveText(rateTexts(previousRateDate));
  await expect(rates).toContainText('Un diferencial negativo indica que el €STR está por debajo del tipo de depósito.');
  const previousText = dateText(previousRateDate);
  await expect(dialog.getByRole('table', { name: `Saldos de la sesión: ${previousText}`, exact: true })).toBeVisible();
  const previousBalance = balances.find(row => row.date === previousRateDate)!;
  await expect(dialog.getByRole('img', { name: 'Evolución del exceso de liquidez publicado' }))
    .toHaveAccessibleDescription(`${previousText}: ${amount(previousBalance.excessLiquidity)}. Millones de euros.`);

  await chooseObservation(session, holiday);
  await expect(rates.locator('time')).toHaveAttribute('datetime', holiday);
  expect(ratesSnapshot.estr.some(([date]) => date === holiday)).toBe(false);
  await expect(rates.locator('dd')).toHaveText(rateTexts(holiday));
  await expect(rates).toContainText('No hay un €STR disponible para esta fecha de referencia');
  await page.locator('html').evaluate(html => { html.style.fontSize = '200%'; });
  await expect(rates.locator('dd')).toHaveText(rateTexts(holiday));
  expect(await rates.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect([...origins]).toEqual([new URL(page.url()).origin]);
});
