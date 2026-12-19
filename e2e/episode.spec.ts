import { expect, test } from '@playwright/test';

test('featured events follow the analysis and group historical episodes in both languages', async ({ page }) => {
  for (const [lang, heading, title] of [
    ['es', 'Eventos destacados', 'El franco suizo en enero de 2015'],
    ['en', 'Featured events', 'The Swiss franc in January 2015']
  ]) {
    await page.goto(`/${lang}/fx/`);
    const events = page.getByRole('region', { name: heading });
    await expect(events.getByRole('heading', { name: heading, level: 2 })).toBeVisible();
    await expect(events.getByRole('heading', { name: title, level: 3 })).toBeVisible();
    await expect(events.getByRole('region', { name: title })).toContainText('CHF/EUR');
    const panel = page.locator('main details');
    await panel.locator('summary').click();
    await expect(panel.getByRole('table').first()).toBeVisible();
    const bottom = await panel.evaluate(el => el.getBoundingClientRect().bottom);
    expect((await events.boundingBox())!.y).toBeGreaterThanOrEqual(bottom);
  }
});

test('the Swiss franc episode opens the announcement between adjacent ECB sessions', async ({ page }) => {
  await page.goto('/es/fx/');
  const episode = page.getByRole('region', { name: 'El franco suizo en enero de 2015' });
  await episode.getByRole('button', { name: 'Explorar' }).click();
  await expect(page).toHaveURL(/pair=CHF-EUR&base=2015-01-14&from=2015-01-14&to=2015-01-16&at=2015-01-15/);
  await expect(page.getByTestId('change')).toHaveText('+16,83 %');
  await expect(page.getByRole('row', { name: /Comparar CHF/ })).toContainText('10/10');
  await expect(episode).toContainText('1,20 CHF por euro');
  await expect(episode.getByRole('link', { name: /Comunicado/ })).toHaveAttribute('href', /^https:\/\/www\.snb\.ch\/.+pre_20150115\.en\.pdf$/);
  await page.reload();
  await expect(episode.getByRole('button', { name: /Anuncio/ })).toHaveAttribute('aria-pressed', 'true');
  await episode.getByRole('button', { name: /Antes/ }).click();
  await expect(page.getByTestId('change')).toHaveText('0,00 %');
  await page.getByRole('button', { name: 'Sesión siguiente' }).click();
  await expect(episode.getByRole('button', { name: /Anuncio/ })).toHaveAttribute('aria-pressed', 'true');
  await episode.getByRole('button', { name: /Después/ }).click();
  await expect(page.getByTestId('change')).toHaveText('+18,58 %');
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  const history = page.getByRole('table', { name: /Evolución de CHF y EUR/ });
  await expect(history.getByRole('row')).toHaveCount(4);
  await expect(history.getByRole('row', { name: /15 ene 2015/ })).toContainText('114,00');
  await expect(history.getByRole('row', { name: /15 ene 2015/ })).toContainText('97,58');
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await episode.getByRole('button', { name: 'Restablecer' }).click();
  await expect(page.getByRole('button', { name: '10A' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Gráfico' })).toHaveAttribute('aria-pressed', 'true');
});
