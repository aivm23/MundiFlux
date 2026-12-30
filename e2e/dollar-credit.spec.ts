import { expect, test, type Locator } from '@playwright/test';
import projection from '../src/lib/markets/credit.json' with { type: 'json' };

const source = 'https://data.bis.org/topics/GLI/tables-and-dashboards/BIS,GLI_E2_1,1.0';
const observations = projection.data.trimEnd().split('\n').slice(1).map(line => {
  const [quarter, ...figures] = line.split(',');
  return { quarter, figures: figures.map(Number) };
});
const methodology = 'https://www.bis.org/statistics/gli/gli_methodology.pdf';
const terms = 'https://data.bis.org/help/legal';
const copy = {
  es: {
    title: 'Crédito en dólares', close: 'Cerrar', quarter: 'Trimestre',
    history: 'Evolución del crédito total', selected: 'Selección', details: 'Datos de la fuente',
    headers: ['Instrumento', 'Miles de millones de USD', 'Variación interanual ajustada'],
    instruments: ['Total publicado', 'Préstamos bancarios', 'Títulos de deuda internacionales'],
    source: 'Banco de Pagos Internacionales (BIS) · GLI E2.1',
    scope: /prestatarios no bancarios.*fuera de Estados Unidos/,
    definition: /transfronterizo y local en moneda extranjera/,
    adjusted: /cuatro variaciones trimestrales ajustadas por tipos de cambio y rupturas de serie/,
    rounding: /dos decimales.*no sustituye el total publicado/,
    coverage: 'Ocho trimestres observados',
    difference: (usd: string, below: boolean) =>
      `En 2025-T2 los componentes suman ${usd} USD ${below ? 'menos' : 'más'} que el total del BIS, antes del redondeo de la consulta.`,
    translation: 'Traducción no oficial de MundiFlux.',
    accessed: 'Datos del BIS consultados el',
    notRelease: 'Esta fecha no indica cuándo publicó o revisó los datos el BIS.',
    noCharge: 'Los datos son de acceso gratuito.',
    noEndorsement: 'La atribución no implica el aval del BIS.'
  },
  en: {
    title: 'Dollar credit', close: 'Close', quarter: 'Quarter',
    history: 'Total credit over time', selected: 'Selected', details: 'Source details',
    headers: ['Instrument', 'USD billions', 'Adjusted year-on-year change'],
    instruments: ['Published total', 'Bank loans', 'International debt securities'],
    source: 'Bank for International Settlements (BIS) · GLI E2.1',
    scope: /non-bank borrowers.*outside the United States/,
    definition: /cross-border and local credit in foreign currency/,
    adjusted: /four quarterly changes adjusted for exchange rates and breaks in series/,
    rounding: /two decimal places.*does not replace the published total/,
    coverage: 'Eight observed quarters',
    difference: (usd: string, below: boolean) =>
      `In 2025-Q2 the components add up to USD ${usd} ${below ? 'less' : 'more'} than the BIS total, before rounding for display.`,
    translation: 'Unofficial MundiFlux translation.',
    accessed: 'BIS data accessed on',
    notRelease: 'This is not the BIS publication or revision date.',
    noCharge: 'The data are freely accessible.',
    noEndorsement: 'Attribution does not imply BIS endorsement.'
  }
} as const;

async function measureValues(cells: Locator) {
  return cells.evaluateAll(elements => elements.map(cell => {
    const bounds = cell.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(cell);
    const rects = [...range.getClientRects()].filter(rect => rect.width > 0);
    return {
      fontSize: parseFloat(getComputedStyle(cell).fontSize),
      fits: rects.length === 1 && rects[0].left >= bounds.left - 1 && rects[0].right <= bounds.right + 1
    };
  }));
}

for (const lang of ['es', 'en'] as const) {
  const labels = copy[lang];
  const locale = lang === 'es' ? 'es-ES' : 'en-GB';
  const billions = new Intl.NumberFormat(locale, { useGrouping: 'always', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 3, maximumFractionDigits: 3
  });
  const quarterLabel = (quarter: string) => lang === 'es' ? quarter.replace('Q', 'T') : quarter;
  const quarters = observations.map(({ quarter }) => quarterLabel(quarter));
  const at = (index: number) => observations.at(index)!;
  const reading = (index: number) => at(index).figures.map((figure, column) => column % 2 === 0
    ? billions.format(figure / 1000) : percent.format(figure / 100).replace('-', '−'));
  const point = ({ quarter, figures }: typeof observations[number]) => `${quarterLabel(quarter)}: ${billions.format(figures[0] / 1000)}`;
  const chartReading = (index: number) =>
    `${labels.selected}: ${point(at(index))}. ${labels.headers[1]}. ${observations.map(point).join('; ')}.`;
  const coverage = `${labels.coverage}: ${quarters[0]} – ${quarterLabel(projection.through)}.`;
  const compared = observations.find(row => row.quarter === '2025-Q2');
  const difference = compared ? Math.round((compared.figures[0] - compared.figures[2] - compared.figures[4]) * 1000) : 0;
  const differenceText = difference ? ` ${labels.difference(new Intl.NumberFormat(locale, { useGrouping: 'always' })
    .format(Math.abs(difference) * 1000), difference > 0)}` : '';
  const accessed = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(projection.accessed));

  test(`${lang}: reads published dollar credit locally and preserves the Treasury reading`, async ({ page }) => {
    const externalRequests: string[] = [];
    page.on('request', request => {
      if (new URL(request.url()).hostname.endsWith('.bis.org')) externalRequests.push(request.url());
    });
    await page.goto(`/${lang}/liquidity/`);
    const board = page.locator('.board');
    const curveReading = await board.getByRole('table').innerText();
    const trigger = page.getByRole('button', { name: labels.title, exact: true });
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog', { name: labels.title, exact: true });
    await expect(dialog.getByRole('heading', { name: labels.title })).toBeFocused();
    await expect(dialog).toContainText(labels.scope);

    const quarter = dialog.getByRole('combobox', { name: labels.quarter, exact: true });
    await expect(dialog.getByRole('combobox')).toHaveCount(1);
    await expect(dialog.getByText(labels.quarter, { exact: true })).toBeVisible();
    expect(quarters).toHaveLength(8);
    await expect(quarter.locator('option')).toHaveText(quarters);
    await expect(quarter).toHaveValue(projection.through);
    const chart = dialog.getByRole('img', { name: labels.history, exact: true });
    await expect(chart).toHaveAccessibleDescription(chartReading(-1));
    const table = dialog.getByRole('table');
    const cells = table.getByRole('cell');
    await expect(table.getByRole('columnheader')).toHaveText(labels.headers);
    await expect(table.getByRole('rowheader')).toHaveText(labels.instruments);
    await expect(table).toHaveAccessibleName(`${labels.title}: ${quarterLabel(projection.through)}`);
    await expect(cells).toHaveText(reading(-1));

    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: labels.close })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(quarter).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await expect(quarter).toHaveValue(at(0).quarter);
    await expect(chart).toHaveAccessibleDescription(chartReading(0));
    await expect(table).toHaveAccessibleName(`${labels.title}: ${quarters[0]}`);
    await expect(cells).toHaveText(reading(0));

    await expect(dialog.getByRole('link', { name: labels.source })).toHaveAttribute('href', source);
    await expect(dialog).toContainText(labels.adjusted);
    await expect(dialog).toContainText(labels.rounding);
    const details = dialog.getByText(labels.details, { exact: true });
    await details.press('Enter');
    await expect(dialog.getByText(labels.definition)).toBeVisible();
    await expect(dialog.getByText(labels.translation, { exact: true })).toBeVisible();
    await expect(dialog.getByText(coverage + differenceText, { exact: true })).toBeVisible();
    const access = dialog.getByText(`${labels.accessed} ${accessed}. ${labels.notRelease}`, { exact: true });
    await expect(access).toBeVisible();
    await expect(dialog.locator('time')).toHaveCount(1);
    await expect(access.locator('time')).toHaveAttribute('datetime', projection.accessed);
    await expect(dialog.locator(`a[href="${methodology}"]`)).toBeVisible();
    await expect(dialog.locator(`a[href="${terms}"]`)).toBeVisible();
    await expect(dialog.getByText(labels.noCharge, { exact: false })).toBeVisible();
    await expect(dialog.getByText(labels.noEndorsement, { exact: false })).toBeVisible();
    expect(externalRequests).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(board.getByRole('table')).toHaveText(curveReading, { useInnerText: true });
  });

  test(`${lang}: dollar credit values remain unbroken at 320px with 200% text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 840 });
    await page.goto(`/${lang}/liquidity/`);
    await page.getByRole('button', { name: labels.title, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: labels.title, exact: true });
    const cells = dialog.getByRole('cell');
    await expect(cells).toHaveText(reading(-1));
    await page.evaluate(async () => { await document.fonts.ready; });
    const initial = await measureValues(cells);

    await page.evaluate(async () => {
      document.documentElement.style.fontSize = '200%';
      await document.fonts.ready;
    });
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await expect(cells).toHaveText(reading(-1));
    await expect(dialog.getByRole('combobox', { name: labels.quarter })).toBeInViewport({ ratio: 1 });
    const enlarged = await measureValues(cells);
    expect(enlarged.every(cell => cell.fits)).toBe(true);
    enlarged.forEach((cell, index) => expect(cell.fontSize).toBeGreaterThanOrEqual(initial[index].fontSize * 2));
  });
}
