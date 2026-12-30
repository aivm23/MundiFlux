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
    const latest = await page.locator('.asof time').innerText();
    const launch = page.getByRole('button', { name: title });
    await expect(launch).toContainText(latest);
    await expect(launch).not.toContainText('CAD');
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
    await expect(from).toHaveValue('EUR');
    await expect(to).toHaveValue('USD');
    await expect(from.getByRole('option')).toHaveCount(11);
    await expect(to.getByRole('option')).toHaveCount(11);
    await expect(dialog.locator('time')).toHaveText(latest);
    await from.selectOption('USD');
    await to.selectOption('CAD');
    await amount.fill(es ? '1234,56' : '1234.56');
    const current = await output.innerText();
    await page.evaluate(() => document.documentElement.style.fontSize = '200%');
    const overflow = () => dialog.evaluate(el => el.scrollWidth - el.clientWidth);

    const changeDate = dialog.getByRole('button', { name: es ? 'Cambiar fecha' : 'Change date' });
    await changeDate.click();
    const picker = page.getByRole('dialog', { name: es ? 'Elegir fecha' : 'Choose date', exact: true });
    const field = picker.getByLabel(es ? 'Fecha de referencia' : 'Reference date');
    const apply = picker.getByRole('button', { name: es ? 'Aplicar fecha' : 'Apply date' });
    await expect(field).toHaveValue((await page.locator('.asof time').getAttribute('datetime'))!);
    await field.fill('2015-01-17');
    await expect(apply).toBeDisabled();
    await expect(picker.getByRole('status')).toContainText(es ? 'sin referencia' : 'no reference rate');
    await page.keyboard.press('Escape');
    await expect(changeDate).toBeFocused();
    expect(await overflow()).toBe(0);
    await expect(output).toHaveText(current);
    await expect(dialog.locator('time')).toHaveText(latest);

    await changeDate.press('Enter');
    await picker.getByRole('button', { name: '2015' }).click();
    await picker.getByRole('button', { name: es ? 'Mes' : 'Month', exact: true }).click();
    await picker.getByRole('button', { name: es ? 'Enero' : 'January' }).click();
    await picker.getByRole('button', { name: es ? 'Día' : 'Day', exact: true }).click();
    await picker.getByRole('button', { name: '15', exact: true }).click();
    await expect(field).toHaveValue('2015-01-15');
    await apply.click();
    await expect(changeDate).toBeFocused();
    expect(await overflow()).toBe(0);
    await expect(dialog.locator('time')).toHaveText(es ? '15 ene 2015' : '15 Jan 2015');
    await expect(amount).toHaveValue(es ? '1234,56' : '1234.56');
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
    await expect(from).toHaveValue('EUR');
    await expect(to).toHaveValue('USD');
    await expect(dialog.locator('time')).toHaveText(latest);
    await dialog.getByRole('button', { name: es ? 'Cerrar' : 'Close', exact: true }).click();
    await expect(launch).toBeFocused();
    await expect(page).toHaveURL(url);
    await expect(chart).toHaveText(reading!);
    await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', /15 (ene|Jan) 2015/);
    expect(await storage()).toEqual(before);
    expect(requests).toEqual([]);
  });
}

test('currency selection stays local and the customizable menu closes before its dialog', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/es/fx/');
  const source = page.getByRole('region', { name: 'Comparador de divisas', exact: true })
    .getByLabel('Divisa de origen', { exact: true });
  await expect(source).toBeVisible();
  const original = await source.inputValue();
  await page.getByRole('button', { name: /Convertir divisas/ }).click();
  const dialog = page.getByRole('dialog');
  const field = dialog.getByLabel('Divisa de origen');
  const customizable = await page.evaluate(() => CSS.supports('appearance: base-select'));
  if (customizable) {
    await field.press('Space');
    const selected = field.locator('option:checked');
    await expect(selected).toBeVisible();
    await expect(selected).toContainText(/EUR.*euro/);
    const bounds = (await selected.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    await page.keyboard.press('Escape');
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('EUR');
    await field.click();
    await field.getByRole('option', { name: /GBP.*libra esterlina/ }).click();
  } else {
    // System menus have no option geometry in the page.
    await field.selectOption('GBP');
  }
  await expect(field).toHaveValue('GBP');
  await expect(dialog).toBeVisible();
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  const target = dialog.getByLabel('Divisa de destino');
  for (const select of [target, field]) {
    if (customizable) {
      await select.click();
      await select.getByRole('option', { name: /NOK.*corona noruega/ }).click();
    } else {
      await select.selectOption('NOK');
    }
    await expect(select).toHaveValue('NOK');
  }
  await expect(target).toHaveValue('GBP');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(source).toHaveValue(original);
});

test('enlarged calendar years stay on one line and arrow keys follow the visible rows', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: /Convertir divisas/ }).click();
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  await page.getByRole('button', { name: 'Cambiar fecha' }).click();
  await page.evaluate(() => document.fonts.ready);
  const picker = page.getByRole('dialog', { name: 'Elegir fecha', exact: true });
  const first = picker.getByRole('button', { name: '2005' });
  expect(await first.evaluate(el => {
    const text = document.createRange();
    text.selectNodeContents(el);
    return text.getClientRects().length;
  })).toBe(1);
  await first.press('ArrowDown');
  const focused = picker.locator('button:focus');
  expect((await focused.boundingBox())!.x).toBeCloseTo((await first.boundingBox())!.x, 0);
  await expect(focused).not.toHaveText('2005');
  expect(await picker.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
});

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

test('the converter uses the full edition, even during playback of an earlier interval', async ({ page }) => {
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
  const latest = await page.locator('.asof time').innerText();
  await expect(dialog.locator('time')).toHaveText(latest);
  await dialog.getByRole('textbox').fill('100');
  await dialog.getByRole('button', { name: 'Change date' }).press('Enter');
  await page.getByLabel('Reference date').fill('2023-01-06');
  await page.getByRole('button', { name: 'Apply date', exact: true }).press('Enter');
  const result = dialog.locator('output');
  await expect(result).toHaveText('USD 105.00');
  const initial = await result.innerText();
  await page.clock.runFor(1000);
  await expect(page).toHaveURL(/at=2015-01-16/);
  await expect(dialog.locator('time')).toHaveText('6 Jan 2023');
  await expect(result).toHaveText(initial);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: /Convert currencies/ }).press('Enter');
  await expect(dialog.locator('time')).toHaveText(latest);
  await expect(dialog.getByRole('textbox')).toHaveValue('');
});
