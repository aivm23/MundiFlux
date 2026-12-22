import { expect, test, type Response } from '@playwright/test';
import { digest, readHistory } from '../src/lib/ecb.ts';
import { units } from '../src/lib/fx.ts';
import { readUpdates } from '../src/lib/updates.ts';
import { compareFranc } from './franc';

function saleLayout(el: Element) {
  const box = el.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const visible = [box.top + 1, box.bottom - 1].every(y => el.contains(document.elementFromPoint(x, y)));
  const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const lines = new Map<number, string>();
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    for (const { index } of node.textContent!.matchAll(/[\d.,]/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const y = range.getBoundingClientRect().top;
      lines.set(y, (lines.get(y) ?? '') + range.toString());
    }
  }
  return { visible, lines: [...lines.values()] };
}

test('settlement recalculates the valuation but changing the asset clears only the amounts', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const archive = page.waitForResponse(/\/eurofxref-hist\./);
  let updates: Response | undefined;
  page.on('response', response => {
    if (/\/updates-[a-f0-9]{64}\.zip$/.test(response.url())) updates = response;
  });
  await page.goto('/es/fx/');
  const launch = page.getByRole('button', { name: /¿Cuánto recibiría en otra moneda al vender mi inversión/ });
  const chart = page.locator('.plot svg');
  await expect(chart).toBeVisible();

  // The purchase is fixed in 2023, but the sale uses the last close in the served originals.
  const hashes = await page.locator('dialog[aria-labelledby="method-title"] .archive-hash').allTextContents();
  const [baseHash, updatesHash] = hashes.map(text => text.replace('SHA-256: ', ''));
  const history = await readHistory(await (await archive).body(), baseHash);
  let close = history.at(-1)!;
  if (updates) {
    const bytes = await updates.body();
    expect(await digest(bytes)).toBe(updatesHash);
    close = (await readUpdates(bytes, close)).at(-1)!;
  }
  await expect(page.locator('.asof time')).toHaveAttribute('datetime', close.date);

  // Round positive proceeds once in cents, independently of the investment calculator.
  const gbp = units(close.quotes.GBP);
  function sale(pence: bigint, target: 'SEK' | 'EUR') {
    const cents = (pence * units(close.quotes[target]) + gbp / 2n) / gbp;
    return (cents / 100n).toLocaleString('es-ES', { useGrouping: true }) + ',' +
      String(cents % 100n).padStart(2, '0');
  }

  const reading = await chart.textContent();
  await launch.click();
  const dialog = page.getByRole('dialog');
  const asset = dialog.getByRole('combobox', { name: 'Moneda de la inversión' });
  const currency = dialog.getByRole('combobox', { name: 'Moneda de liquidación' });
  await expect(asset).toHaveValue('USD');
  await expect(currency).toHaveValue('EUR');
  await expect(currency.getByRole('option')).toHaveCount(10);
  await expect(currency.locator('option[value=USD]')).toHaveCount(0);
  const url = page.url();
  const requests: string[] = [];
  page.on('request', req => requests.push(req.url()));
  const date = dialog.getByRole('button', { name: /Fecha de compra/ });
  const initial = dialog.getByLabel('Inversión inicial en USD');
  const current = dialog.getByLabel('Valor actual en USD');
  await expect(date).toBeFocused();
  await date.click();
  const picker = page.getByRole('dialog', { name: 'Elegir fecha', exact: true });
  await picker.getByLabel('Fecha de compra').fill('2023-01-08');
  await expect(picker.getByRole('status')).toContainText('6 ene 2023');
  await picker.getByRole('button', { name: 'Aplicar fecha' }).click();
  await expect(date).toBeFocused();
  await expect(date).toHaveAccessibleName('Fecha de compra: 8 ene 2023');
  await initial.fill('10000,00');
  await current.fill('12000');
  await currency.selectOption('CHF');
  await current.press('Enter');
  const result = dialog.getByRole('region', { name: 'Venta estimada' });
  await expect(result).toBeFocused();
  await expect(result).toContainText('1 USD = 0,93943 CHF');
  await expect(result).toContainText('9.394,29 CHF');
  await expect(result).toContainText('No hay sesión el 8 ene 2023');
  await currency.selectOption('JPY');
  await expect(result).toContainText('1.345.714 JPY');
  await expect(result.locator('strong')).toHaveText(/^[\d.]+\sJPY$/);
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(date).toHaveText('8 ene 2023');
  await expect(initial).toHaveValue('10000,00');
  await expect(current).toHaveValue('12000');
  await expect(asset).toHaveAccessibleDescription('Cambiar la moneda de la inversión borra los dos importes.');
  await asset.selectOption('GBP');
  await expect(result).toHaveCount(0);
  await expect(date).toHaveText('8 ene 2023');
  await expect(currency).toHaveValue('JPY');
  const paid = dialog.getByLabel('Inversión inicial en GBP');
  const held = dialog.getByLabel('Valor actual en GBP');
  await expect(paid).toHaveValue('');
  await expect(held).toHaveValue('');
  await currency.selectOption('SEK');
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  await paid.fill('10000');
  await held.fill('12000');
  await held.press('Enter');
  await expect(result).toContainText('1 GBP = 12,724 SEK');
  await expect(result).toContainText('127.244,98 SEK');
  const proceeds = result.locator('strong');
  const kronor = sale(1_200_000n, 'SEK');
  await expect(proceeds).toHaveText(`${kronor} SEK`);
  await expect(proceeds).toBeInViewport({ ratio: 1 });
  expect(await proceeds.evaluate(saleLayout)).toEqual({ visible: true, lines: [kronor] });
  await expect(result).toContainText('Rendimiento en GBP para recuperar el coste');
  await expect(result).toContainText('Efecto total de la divisa');
  await expect(result).toContainText('No hay sesión el 8 ene 2023');
  await currency.selectOption('EUR');
  await expect(result).toContainText('11.302,63 €');
  await expect(proceeds).toHaveText(`${sale(1_200_000n, 'EUR')} €`);
  await expect(paid).toHaveValue('10000');
  await expect(held).toHaveValue('12000');
  await currency.selectOption('SEK');
  await held.fill('90071992547409,91');
  await held.press('Enter');
  await expect(proceeds).toHaveText(`${sale(9_007_199_254_740_991n, 'SEK')} SEK`);
  const large = await proceeds.evaluate(saleLayout);
  expect(large.visible).toBe(true);
  for (const line of large.lines.slice(0, -1)) expect(line).toMatch(/\.$/);
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.evaluate(() => document.documentElement.style.fontSize = '');
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await expect(chart).toHaveText(reading!);
  await launch.press('Enter');
  await expect(asset).toHaveValue('USD');
  await expect(date).toHaveText('Elegir fecha');
  for (const input of [initial, current]) await expect(input).toHaveValue('');
  await expect(currency).toHaveValue('EUR');
  await expect(result).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(url);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});

test('all 110 investment pairs are available without offering self-settlement', async ({ page }) => {
  await page.goto('/en/fx/');
  await page.getByRole('button', { name: 'Investment calculator', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const asset = dialog.getByRole('combobox', { name: 'Investment currency' });
  const settlement = dialog.getByRole('combobox', { name: 'Settlement currency' });
  const codes = ['EUR', 'USD', 'CHF', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK'];
  await expect(asset.getByRole('option')).toHaveCount(codes.length);
  await expect(asset).toHaveAccessibleDescription('Changing the investment currency clears both amounts.');
  for (const code of codes) {
    const previous = await asset.inputValue();
    const target = await settlement.inputValue();
    await asset.selectOption(code);
    await expect(asset).toHaveValue(code);
    await expect(settlement).toHaveValue(code === target ? previous : target);
    const options = await settlement.locator('option').evaluateAll(rows =>
      rows.map(row => row.getAttribute('value')));
    expect(options).toEqual(codes.filter(other => other !== code));
    await expect(dialog.getByLabel('Initial investment in ' + code)).toBeEditable();
    await expect(dialog.getByLabel('Current value in ' + code)).toBeEditable();
  }
});

test('an immediate reopen starts a fresh investment before the queued close event', async ({ page }) => {
  await page.goto('/en/fx/');
  const launch = page.getByRole('button', { name: 'Investment calculator', exact: true });
  await launch.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Investment currency').selectOption('NOK');
  await dialog.getByLabel('Settlement currency').selectOption('SEK');
  await dialog.getByLabel('Initial investment in NOK').fill('300');
  await dialog.getByLabel('Current value in NOK').fill('355');
  const firstFocus = await launch.evaluateHandle(button => {
    const previous = document.querySelector<HTMLDialogElement>('dialog[open]')!;
    previous.close();
    const snapshot: { amounts?: string[] } = {};
    document.addEventListener('focusin', function capture(event) {
      const opened = event.target instanceof Element && event.target.closest('dialog[open]');
      if (!opened) return;
      document.removeEventListener('focusin', capture);
      snapshot.amounts = Array.from(opened.querySelectorAll('input'), input => input.value);
    });
    button.closest('button')!.click();
    return snapshot;
  });
  await expect.poll(() => firstFocus.jsonValue()).toEqual({ amounts: ['', ''] });
  await expect(dialog.getByLabel('Investment currency')).toHaveValue('USD');
  await expect(dialog.getByLabel('Settlement currency')).toHaveValue('EUR');
  await expect(dialog.getByRole('button', { name: /Purchase date/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
});

test('a weekend purchase uses the dated previous reference, never the cursor or a remote calculator', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/es/fx/');
  await compareFranc(page);
  await expect(page).toHaveURL(/at=2015-01-15/);
  const url = page.url();
  const cutoff = await page.locator('.asof time').innerText();
  const requests: string[] = [];
  page.on('request', req => requests.push(req.url()));
  const launch = page.getByRole('button', { name: 'Simulador de inversión', exact: true });
  await expect(launch).toBeVisible();
  await launch.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Si vendo, ¿cuánto recibo?' });
  const purchase = dialog.getByRole('button', { name: /Fecha de compra/ });
  const initial = dialog.getByLabel('Inversión inicial en USD');
  const current = dialog.getByLabel('Valor actual en USD');
  await expect(purchase).toBeFocused();
  await purchase.press('Enter');
  const picker = page.getByRole('dialog', { name: 'Elegir fecha', exact: true });
  await picker.getByRole('button', { name: '2023' }).click();
  await picker.getByRole('button', { name: 'Mes', exact: true }).click();
  await picker.getByRole('button', { name: 'Enero' }).click();
  await picker.getByRole('button', { name: 'Día', exact: true }).click();
  await picker.getByRole('button', { name: '8', exact: true }).click();
  await picker.getByRole('button', { name: 'Aplicar fecha' }).click();
  await initial.fill('10000,00');
  await current.fill('0');
  await current.press('Enter');
  const result = dialog.getByRole('region', { name: 'Venta estimada' });
  await expect(result).toContainText('6 ene 2023');
  await expect(result).toContainText('1 USD = 0,95238 EUR');
  await expect(result).toContainText(cutoff);
  await expect(result).toContainText('−9.523,81 €');
  await expect(result).toContainText('−100,00 %');
  await expect(result).toContainText('0,00 €');
  await expect(dialog).toContainText('No hay sesión el 8 ene 2023');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await initial.fill(',50');
  await current.fill('.50');
  await current.press('Enter');
  await expect(result).toBeFocused();
  await expect(result).toContainText('0,48 €');
  const valuation = await result.innerText();
  await purchase.press('Enter');
  await picker.getByRole('button', { name: 'Aplicar fecha' }).press('Enter');
  await expect(purchase).toBeFocused();
  await expect(result).toHaveText(valuation, { useInnerText: true });
  await purchase.press('Enter');
  await picker.getByLabel('Fecha de compra').fill('2023-01-09');
  await picker.getByRole('button', { name: 'Aplicar fecha' }).press('Enter');
  await expect(result).toHaveCount(0);
  await expect(initial).toHaveValue(',50');
  await expect(current).toHaveValue('.50');
  await current.press('Enter');
  await expect(result).toContainText('9 ene 2023');
  await initial.fill('1.234,56');
  await expect(result).toHaveCount(0);
  await current.press('Enter');
  await expect(dialog.getByRole('alert')).toContainText('sin separadores de miles');
  await expect(result).toHaveCount(0);
  await purchase.click();
  await picker.getByLabel('Fecha de compra').fill('2000-01-01');
  await expect(picker.getByRole('status')).toContainText('fecha de compra');
  await expect(picker.getByRole('button', { name: 'Aplicar fecha' })).toBeDisabled();
  await page.mouse.click(2, 2);
  await expect(purchase).toBeFocused();
  await expect(purchase).toHaveText('9 ene 2023');
  await expect(initial).toHaveValue('1.234,56');
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await launch.press('Enter');
  await expect(purchase).toHaveText('Elegir fecha');
  for (const input of [initial, current]) await expect(input).toHaveValue('');
  await current.press('Enter');
  await expect(dialog.getByRole('alert')).toContainText('fecha de compra');
  await expect(result).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(url);
  await expect(page.getByTestId('change')).toHaveText('+16,83 %');
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});
