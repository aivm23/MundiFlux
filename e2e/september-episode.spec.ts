import { expect, test, type Locator, type Page } from '@playwright/test';
import portfolioProjection from '../src/lib/markets/portfolio.json' with { type: 'json' };
import rateProjection from '../src/lib/markets/rates.json' with { type: 'json' };

const copy = {
  es: {
    title: 'Septiembre de 2026', theme: 'Cambiar tema', fx: 'Divisas', liquidity: 'Liquidez',
    months: ['ago 2026', 'sept 2026'], sessions: ['15 sept 2026', '16 sept 2026'],
    quotes: ['11,0232', '11,2329'], nominal: 'Variación nominal: +1,90 %',
    portfolio: 'Transacciones mensuales de cartera (EA21), millones de euros', net: 'Saldo neto',
    overnight: 'Tipos a un día, en porcentaje anual', dfr: 'Tipo de depósito (DFR)', spread: '€STR − tipo de depósito',
    retrospective: 'No refleja lo que se sabía en septiembre.', revision: 'Los datos pueden incluir revisiones posteriores.',
    balanceMethod: 'MundiFlux calcula el saldo: activos − pasivos.', spreadMethod: 'MundiFlux calcula la diferencia.',
    details: 'Datos de la fuente', releaseLimit: 'Las fechas de consulta no indican cuándo se publicaron los datos.',
    observations: ['Captura de EUR/SEK:', 'Cartera consultada en Eurostat:', 'Tipos consultados en el BCE:'],
    fxCaption: 'EUR/SEK y precios', liquidityCaption: 'Liquidez bancaria',
    portfolioSource: 'BCE vía Eurostat (bop_eu6_m)', estrSource: '€STR del BCE', keyRates: 'Tipos oficiales del BCE',
    locale: 'es-ES', noData: 'Sin dato', bp: 'pb'
  },
  en: {
    title: 'September 2026', theme: 'Change theme', fx: 'Currencies', liquidity: 'Liquidity',
    months: ['Aug 2026', 'Sept 2026'], sessions: ['15 Sept 2026', '16 Sept 2026'],
    quotes: ['11.0232', '11.2329'], nominal: 'Nominal change: +1.90%',
    portfolio: 'Monthly portfolio transactions (EA21), EUR millions', net: 'Net balance',
    overnight: 'Overnight rates, annual percentage', dfr: 'Deposit rate (DFR)', spread: '€STR − deposit rate',
    retrospective: 'It does not show what was known in September.', revision: 'The data may include later revisions.',
    balanceMethod: 'MundiFlux calculates the balance: assets − liabilities.', spreadMethod: 'MundiFlux calculates the spread.',
    details: 'Source details', releaseLimit: 'Access dates do not indicate when the data were released.',
    observations: ['EUR/SEK capture:', 'Portfolio accessed via Eurostat:', 'Rates accessed from the ECB:'],
    fxCaption: 'EUR/SEK and prices', liquidityCaption: 'Bank liquidity',
    portfolioSource: 'ECB via Eurostat (bop_eu6_m)', estrSource: 'ECB €STR', keyRates: 'ECB key interest rates',
    locale: 'en-GB', noData: 'No data', bp: 'bp'
  }
} as const;

type Lang = keyof typeof copy;
const months = ['2026-08', '2026-09'];
const sessions = ['2026-09-15', '2026-09-16'];
const accessed = ['2026-12-20T07:48:05.615Z', portfolioProjection.accessed, rateProjection.accessed];
const portfolio: { month: string; total: { assetsTenths: number; liabilitiesTenths: number } }[] =
  JSON.parse(portfolioProjection.data);
type Rate = [string, string];
const rates: { estr: Rate[]; depositFacility: Rate[] } = JSON.parse(rateProjection.data);

function expectData(lang: Lang) {
  const { locale, noData, bp } = copy[lang];
  const signed = (value: number) => value.toLocaleString(locale, {
    minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: 'always', signDisplay: 'exceptZero'
  }).replace('-', '−');
  const percent = (value: string | undefined) => value === undefined ? noData : (Number(value) / 100).toLocaleString(locale, {
    style: 'percent', minimumFractionDigits: 3, maximumFractionDigits: 3
  });
  const balances = months.map(month => {
    const total = portfolio.find(row => row.month === month)?.total;
    return total ? signed((total.assetsTenths - total.liabilitiesTenths) / 10) : noData;
  });
  const estr = sessions.map(date => rates.estr.find(([reference]) => date === reference)?.[1]);
  const deposits = sessions.map(date => rates.depositFacility.filter(([effective]) => effective <= date).at(-1)?.[1]);
  const spreads = estr.map((rate, i) => {
    const deposit = deposits[i];
    return rate === undefined || deposit === undefined ? noData : `${signed((Number(rate) - Number(deposit)) * 100)} ${bp}`;
  });
  return { balances, overnight: [...estr.map(percent), ...deposits.map(percent), ...spreads] };
}

async function openEpisode(page: Page, lang: Lang) {
  await page.goto(`/${lang}/capital/`);
  const title = copy[lang].title;
  const trigger = page.getByRole('button', { name: title, exact: true });
  const dialog = page.getByRole('dialog', { name: title, exact: true });
  await expect(trigger).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await trigger.press('Enter');
  await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeFocused();
  return { dialog, trigger };
}

async function expectPeriods(table: Locator, iso: string[], dates: readonly string[]) {
  const periods = table.getByRole('columnheader').locator('time');
  await expect(periods).toHaveText(dates);
  expect(await periods.evaluateAll(elements => elements.map(el => el.getAttribute('datetime')))).toEqual(iso);
}

for (const lang of ['es', 'en'] as const) {
  const labels = copy[lang];
  const data = expectData(lang);
  const dateText = (iso: string) => new Intl.DateTimeFormat(labels.locale, {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(iso));

  test(`${lang}: EUR/SEK compares only the two monthly averages and the nominal change`, async ({ page }) => {
    const { dialog } = await openEpisode(page, lang);
    const fx = dialog.getByRole('table', { name: /EUR\/SEK/ });
    await expectPeriods(fx, months, labels.months);
    await expect(fx.getByRole('cell')).toHaveText(labels.quotes);
    await expect(dialog.getByText(labels.nominal, { exact: true })).toBeVisible();
  });

  test(`${lang}: EA21 shows the signed monthly assets-minus-liabilities balance`, async ({ page }) => {
    const { dialog } = await openEpisode(page, lang);
    const portfolio = dialog.getByRole('table', { name: labels.portfolio, exact: true });
    await expectPeriods(portfolio, months, labels.months);
    await expect(portfolio.getByRole('rowheader')).toHaveText([labels.net]);
    await expect(portfolio.getByRole('cell')).toHaveText(data.balances);
  });

  test(`${lang}: overnight rates use the reference sessions and the deposit rate in force`, async ({ page }) => {
    const { dialog } = await openEpisode(page, lang);
    const rates = dialog.getByRole('table', { name: labels.overnight, exact: true });
    await expectPeriods(rates, sessions, labels.sessions);
    await expect(rates.getByRole('rowheader')).toHaveText(['€STR', labels.dfr, labels.spread]);
    await expect(rates.getByRole('cell')).toHaveText(data.overnight);
  });

  test(`${lang}: the retrospective separates observation and provenance and links to both sections`, async ({ page }) => {
    let { dialog } = await openEpisode(page, lang);
    await expect(dialog).toContainText(labels.retrospective);
    await expect(dialog).toContainText(labels.revision);
    await expect(dialog).toContainText(labels.balanceMethod);
    await expect(dialog).toContainText(labels.spreadMethod);
    await expect(dialog.locator('.intro time')).toHaveCount(0);
    await expect(dialog.getByRole('link', { name: 'Eurostat (ert_bil_eur_m)', exact: true })).toHaveAttribute('href',
      'https://ec.europa.eu/eurostat/databrowser/view/ert_bil_eur_m/default/table?lang=en');
    await expect(dialog.getByRole('link', { name: labels.portfolioSource, exact: true })).toHaveAttribute('href',
      'https://ec.europa.eu/eurostat/databrowser/view/bop_eu6_m/default/table?lang=en');
    await expect(dialog.getByRole('link', { name: labels.estrSource, exact: true })).toHaveAttribute('href',
      'https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_short-term_rate/html/index.en.html');
    await expect(dialog.getByRole('link', { name: labels.keyRates, exact: true })).toHaveAttribute('href',
      'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html');
    await expect(dialog.locator('a[href*="bundesbank.de"]')).toHaveCount(0);
    await dialog.getByText(labels.details, { exact: true }).press('Enter');
    const details = dialog.locator('details[open]');
    await expect(details).toContainText(labels.releaseLimit);
    await expect(details.locator('time')).toHaveCount(3);
    for (const [i, label] of labels.observations.entries()) {
      const entry = details.getByText(label, { exact: false });
      const date = entry.locator('time');
      await expect(date).toBeVisible();
      await expect(date).toHaveText(dateText(accessed[i]));
      await expect(date).toHaveAttribute('datetime', accessed[i]);
    }
    const fx = dialog.getByRole('link', { name: labels.fx, exact: true });
    await expect(fx.locator('..')).toContainText(labels.fxCaption);
    await fx.click();
    await expect(page).toHaveURL(`/${lang}/fx/`);
    ({ dialog } = await openEpisode(page, lang));
    const liquidity = dialog.getByRole('link', { name: labels.liquidity, exact: true });
    await expect(liquidity.locator('..')).toContainText(labels.liquidityCaption);
    await liquidity.click();
    await expect(page).toHaveURL(`/${lang}/liquidity/`);
  });

  test(`${lang}: amounts fit at 320px in both themes at 200% text, with local requests and keyboard focus`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 780 });
    const origins = new Set<string>();
    page.on('request', request => origins.add(new URL(request.url()).origin));
    const { dialog, trigger } = await openEpisode(page, lang);
    const cells = dialog.getByRole('cell');
    const amounts = [...labels.quotes, ...data.balances, ...data.overnight];
    await expect(cells).toHaveText(amounts);
    const initialFont = await cells.first().evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    await page.locator('html').evaluate(el => { el.style.fontSize = '200%'; });
    await page.evaluate(() => document.fonts.ready);
    const theme = page.getByRole('button', { name: labels.theme, includeHidden: true });
    for (const dark of [false, true]) {
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      if ((await theme.getAttribute('aria-pressed') === 'true') !== dark) await theme.press('Enter');
      await expect(theme).toHaveAttribute('aria-pressed', String(dark));
      await trigger.press('Enter');
      await expect(dialog.getByRole('heading', { name: labels.title, exact: true })).toBeFocused();
      await expect(cells).toHaveText(amounts);
      await expect(cells.first()).toBeInViewport({ ratio: 1 });
      await expect(cells.nth(1)).toBeInViewport({ ratio: 1 });
      expect(await cells.first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(initialFont * 2);
      expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
      expect(await cells.evaluateAll(elements => elements.every(cell => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        const bounds = cell.getBoundingClientRect();
        return [...range.getClientRects()].every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1);
      }))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(`/${lang}/capital/`);
    expect([...origins]).toEqual([new URL(page.url()).origin]);
  });
}
