import { expect, test } from '@playwright/test';
import { compareFranc } from './franc';

for (const lang of ['es', 'en']) {
  test(`converting a historical amount stays private and leaves the selected comparison intact (${lang})`, async ({ page }) => {
    const es = lang === 'es';
    const title = es ? 'Convertir divisas' : 'Convert currencies';
    const source = es ? 'Divisa de origen' : 'Source currency';
    const target = es ? 'Divisa de destino' : 'Target currency';
    const swap = es ? 'Invertir par' : 'Swap currencies';
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(`/${lang}/fx/`);
    await compareFranc(page);
    await page.getByLabel(source).selectOption('USD');
    await expect(page).toHaveURL(/pair=USD-EUR/);
    await page.getByLabel(target).selectOption('CAD');
    await expect(page).toHaveURL(/pair=USD-CAD/);
    const url = page.url();
    const chart = page.locator('.plot svg');
    const reading = await chart.textContent();
    const launch = page.getByRole('button', { name: title });
    await expect(launch).toHaveAttribute('aria-haspopup', 'dialog');
    const dialog = page.getByRole('dialog', { name: title });
    const amount = dialog.getByRole('textbox', { name: /Importe|Amount/ });
    const output = dialog.locator('output');
    const from = dialog.getByLabel(source), to = dialog.getByLabel(target);
    const storage = () => page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
    const before = await storage();
    const requests: string[] = [];
    page.on('request', req => requests.push(req.url()));
    await launch.press('Enter');
    await expect(amount).toBeFocused();
    await expect(amount).toHaveValue('');
    await expect(from).toHaveValue('USD');
    await expect(to).toHaveValue('CAD');
    await expect(from.getByRole('option')).toHaveCount(11);
    await expect(to.getByRole('option')).toHaveCount(11);
    await expect(dialog.locator('time')).toHaveText(es ? '15 ene 2015' : '15 Jan 2015');
    await amount.fill(es ? '1234,56' : '1234.56');
    await expect(output).toHaveText(es ? '1.460,95 CAD' : 'CAD 1,460.95');
    expect(await storage()).toEqual(before);
    await dialog.getByRole('button', { name: swap }).click();
    await expect(output).toHaveText(es ? '1.043,25 USD' : 'USD 1,043.25');
    await to.selectOption('JPY');
    await expect(output).toHaveText(es ? '121.612 JPY' : 'JPY 121,612');
    await from.selectOption('EUR');
    await expect(output).toHaveText(es ? '168.493 JPY' : 'JPY 168,493');
    await amount.fill('1,234.56');
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(output).not.toContainText(/\d/);
    const error = dialog.getByRole('alert');
    await expect(error).toContainText(es ? 'sin separadores de miles' : 'no thousands separators');
    await amount.fill('90071992547409.92');
    await expect(error).toHaveText(es ? 'El importe máximo es 90071992547409,91.' : 'The maximum amount is 90071992547409.91.');
    await expect(output).not.toContainText(/\d/);
    await amount.fill('0');
    await expect(error).toHaveCount(0);
    await expect(output).toHaveText(es ? '0 JPY' : 'JPY 0');
    await page.keyboard.press('Escape');
    await expect(launch).toBeFocused();
    await expect(dialog).toHaveCount(0);
    await launch.press('Enter');
    await expect(amount).toHaveValue('');
    await expect(from).toHaveValue('USD');
    await expect(to).toHaveValue('CAD');
    await dialog.getByRole('button', { name: es ? 'Cerrar' : 'Close', exact: true }).click();
    await expect(launch).toBeFocused();
    await expect(page).toHaveURL(url);
    await expect(chart).toHaveText(reading!);
    await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', /15 (ene|Jan) 2015/);
    expect(await storage()).toEqual(before);
    expect(requests).toEqual([]);
  });
}

test('reopening before the native close event starts a fresh conversion', async ({ page }) => {
  await page.goto('/en/fx/');
  const launch = page.getByRole('button', { name: /Convert currencies/ });
  await launch.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Convert currencies' });
  const input = dialog.getByRole('textbox');
  await input.fill('125.50');
  await dialog.getByRole('button', { name: 'Close', exact: true }).evaluate(async button => {
    const closed = new Promise<void>(resolve => button.closest('dialog')!
      .addEventListener('close', () => resolve(), { once: true }));
    button.closest('button')!.click();
    // Focus returns to the launcher synchronously, before the queued close event.
    (document.activeElement as HTMLButtonElement).click();
    await closed;
  });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
});

test('the converter keeps the confirmed date even if playback finishes while open', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-05-04T10:00Z') });
  await page.goto('/en/fx/');
  await compareFranc(page);
  await page.clock.pauseAt(new Date('2026-05-04T10:01Z'));
  const slider = page.locator('.slider input');
  await slider.press('Home');
  await expect(page).toHaveURL(/at=2015-01-14/);
  await page.getByRole('button', { name: 'Play', exact: true }).press('Enter');
  await page.clock.runFor(1000);
  await expect(slider).toHaveAttribute('aria-valuetext', /15 Jan 2015/);
  await page.getByRole('button', { name: /Convert currencies/ }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Convert currencies' });
  await expect(dialog.locator('time')).toHaveText('14 Jan 2015');
  await dialog.getByRole('textbox').fill('100');
  const result = dialog.locator('output');
  await expect(result).toContainText(/EUR \d/);
  const initial = await result.innerText();
  await page.clock.runFor(1000);
  await expect(page).toHaveURL(/at=2015-01-16/);
  await expect(dialog.locator('time')).toHaveText('14 Jan 2015');
  await expect(result).toHaveText(initial);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: /Convert currencies/ }).press('Enter');
  await expect(dialog.locator('time')).toHaveText('16 Jan 2015');
  await expect(dialog.getByRole('textbox')).toHaveValue('');
});
