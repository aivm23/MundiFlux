import { expect, test, type Locator } from '@playwright/test';
import portfolio from '../src/lib/markets/portfolio.json' with { type: 'json' };
import futures from '../src/lib/markets/futures.json' with { type: 'json' };
import treasury from '../src/lib/markets/treasury.json' with { type: 'json' };
import balances from '../src/lib/markets/balances.json' with { type: 'json' };
import rateBlock from '../src/lib/markets/rates.json' with { type: 'json' };

const day = (iso: string, locale = 'en-GB') => new Date(iso).toLocaleDateString(locale, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
});

async function openDetails(scope: Locator, label: string, marker: string) {
  const summary = scope.getByText(label, { exact: true });
  await expect(summary).toBeVisible({ timeout: 1_500 });
  const row = scope.getByText(marker, { exact: true });
  await expect(row).toHaveCount(1);
  await expect(row).toBeHidden();
  await summary.press('Enter');
  await expect(row).toBeVisible();
  return summary;
}

test('TIC identifies the source as a reference, not a publication of synthetic observations', async ({ page }) => {
  await page.goto('/es/capital/');
  const main = page.getByRole('main');
  await expect(main.getByText('Ejemplo sintético', { exact: true })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Tesoro de EE. UU. · TIC' })).toBeVisible();
  const summary = await openDetails(main, 'Datos de la fuente', 'Ejemplo mensual con importes ficticios. El TIC solo sirve de referencia metodológica.');
  const details = main.locator('details[open]');
  await expect(details).toContainText('Sin publicación, actualización ni captura del proveedor para este ejemplo.');
  await expect(details.locator('time')).toHaveCount(0);
  await expect(details).toContainText('No se ha verificado una licencia mundial para las tablas SLT.');
  await summary.press('Space');
  await expect(details).toHaveCount(0);
  await expect(summary).toBeFocused();
});

test('portfolio separates the last observation from access via Eurostat', async ({ page }) => {
  const origins = new Set<string>();
  page.on('request', request => origins.add(new URL(request.url()).origin));
  await page.goto('/es/capital/');
  const trigger = page.getByRole('button', { name: 'Cartera de la eurozona', exact: true });
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Cartera de la eurozona' });
  const period = dialog.getByRole('combobox', { name: 'Periodo' });
  await period.selectOption('year');
  await openDetails(dialog, 'Datos de la fuente', 'Consultado en Eurostat:');
  const details = dialog.locator('details[open]');
  const months = JSON.parse(portfolio.data);
  const month = new Intl.DateTimeFormat('es-ES', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  await expect(details).toContainText(`Transacciones mensuales, ${months.length} meses.`);
  await expect(details.locator('time')).toHaveText([
    month.format(new Date(months[0].month)), month.format(new Date(portfolio.through)), day(portfolio.accessed, 'es-ES')
  ]);
  await expect(dialog.getByRole('link', { name: 'BCE vía Eurostat (bop_eu6_m)' }))
    .toHaveAttribute('href', /ec\.europa\.eu\/eurostat\/databrowser\/view\/bop_eu6_m\//);
  await expect(details).toContainText('La consulta no indica cuándo se publicaron los datos.');
  await expect(details).toContainText('antes de distribuir o monetizar');
  await expect(period).toHaveValue('year');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  expect([...origins]).toEqual([new URL(page.url()).origin]);
});

test('futures use the existing method disclosure without treating a report date as a release', async ({ page }) => {
  await page.goto('/en/capital/');
  await page.getByRole('button', { name: 'Currency futures', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Currency futures' });
  const date = dialog.getByRole('combobox', { name: 'Report date', exact: true });
  const first = JSON.parse(futures.data)[0].date;
  await date.selectOption(first);
  await openDetails(dialog, 'How to read the positions',
    'No dataset-specific licence was verified. Check applicable rights and third-party material before distributing this snapshot.');
  const details = dialog.locator('details[open]');
  await expect(details).toContainText('10 reports, 7 CME contracts.');
  await expect(details.locator('time')).toHaveText([day(first), day(futures.through), day(futures.accessed)]);
  await expect(details).toContainText('Data accessed on');
  await expect(dialog).toContainText('The report date is the date the positions were measured, not the release date.');
  await expect(date).toHaveValue(first);
  await expect(date).toHaveCount(1);
});

test.describe('nominal curve without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('shows the latest cut, access, usual release time and scoped CC0 attribution', async ({ page }) => {
    await page.goto('/en/liquidity/');
    const main = page.getByRole('main');
    await expect(main.getByRole('button', { name: 'Bank liquidity', exact: true })).toHaveCount(0);
    await expect(main.getByRole('link', { name: 'US Treasury · CMT' })).toBeVisible();
    await openDetails(main, 'Source details', 'Release:');
    const details = main.locator('details[open]');
    const { curves } = JSON.parse(treasury.data);
    await expect(details).toContainText(`${curves.length} daily sessions`);
    await expect(details).toContainText('14 maturities');
    await expect(details.locator('time')).toHaveText([day(curves[0].date), day(treasury.through), day(treasury.accessed)]);
    await expect(details).toContainText('usually around 18:00 New York time');
    await expect(details).toContainText('Not a verified release time for this cut');
    await expect(details).toContainText('This is not a release date.');
    await expect(details.getByRole('link', { name: 'CC0 1.0 · 015-DO-036' })).toHaveAttribute('href', /catalog\.data\.gov/);
    await expect(details.getByRole('link', { name: 'CC0 1.0 · 015-DO-020' })).toHaveAttribute('href', /catalog\.data\.gov/);
    await expect(details).toContainText('does not extend to TIC');
  });
});

test('bank liquidity has its own cut and readable limits on a narrow screen in dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/en/liquidity/');
  const theme = page.getByRole('button', { name: 'Change theme' });
  if (await theme.getAttribute('aria-pressed') === 'false') await theme.click();
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Bank liquidity', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Bank liquidity' });
  await openDetails(dialog, 'Source details', 'Eurosystem balances');
  const details = dialog.locator('details[open]');
  const sessions = JSON.parse(balances.data);
  await expect(details.getByText(`${sessions.length} daily balances`).locator('time'))
    .toHaveText([day(sessions[0].date), day(balances.through)]);
  await expect(details.getByText(/Balances accessed from the ECB:/).locator('time')).toHaveText(day(balances.accessed));
  await expect(details.getByRole('link', { name: 'ESCB reuse policy' })).toHaveAttribute('href', /ecb\.europa\.eu\/stats\//);
  await expect(details).toContainText('unmodified public statistics with attribution');
  await expect(details).toContainText('Check rights for third-party material and redistribution of extracts.');
  const rates = details.getByRole('region', { name: 'Rate sources' });
  await expect(details).toContainText('Source for the unmodified values: ECB statistics.');
  await expect(rates.getByRole('link', { name: 'ECB €STR' })).toHaveAttribute('href', /data\.ecb\.europa\.eu\/data\/datasets\/EST\//);
  await expect(rates.getByRole('link', { name: 'ECB deposit facility rate (DFR)' })).toHaveAttribute('href', /data\.ecb\.europa\.eu\/data\/datasets\/FM\//);
  await expect(rates.getByRole('link', { name: '€STR disclaimer' })).toHaveAttribute('href', /#disclaimer$/);
  await expect(rates.locator('time')).toHaveText([day(rateBlock.through), day(rateBlock.accessed)]);
  await expect(dialog.getByRole('button', { name: /^Session:/ })).toHaveText(day(balances.through));
  await page.locator('html').evaluate(html => { html.style.fontSize = '200%'; });
  await expect(rates).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
});
