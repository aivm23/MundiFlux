import { expect, test } from 'vitest';
import { currencies, type Quotes } from '../src/lib/fx.ts';
import { convert } from '../src/lib/money.ts';

const quotes = Object.fromEntries(currencies.map(code => [code, '1'])) as Quotes;

function display(value: string, rates: Quotes, from: keyof Quotes, to: keyof Quotes) {
  const result = convert(value, rates, from, to);
  return result === null ? null : new Intl.NumberFormat('en-GB', { style: 'currency', currency: to }).format(result);
}

test('conversion uses both original quotes in the selected direction, never the displayed rate', () => {
  const rates = { ...quotes, USD: '1.1708', CAD: '1.3855' };
  expect(display('1234,56', rates, 'USD', 'CAD')).toBe('CA$1,460.95');
  expect(display('1234.56', rates, 'CAD', 'USD')).toBe('US$1,043.25');
  expect(display('100', rates, 'EUR', 'USD')).toBe('US$117.08');
});

test('only the target amount is rounded, including half cents and whole yen', () => {
  const rates = { ...quotes, USD: '2', JPY: '200.99' };
  expect(display('2.01', rates, 'USD', 'EUR')).toBe('€1.01');
  expect(display('1', rates, 'USD', 'JPY')).toBe('JP¥100');
  expect(display('1', { ...rates, JPY: '201' }, 'USD', 'JPY')).toBe('JP¥101');
});

test('sub-cent quote differences survive until the final rounding', () => {
  const rates = { ...quotes, CHF: '2', SEK: '1.00000001', NOK: '0.99999999' };
  expect(convert('.01', rates, 'CHF', 'SEK')).toBe('1e-2');
  expect(convert('.01', rates, 'CHF', 'NOK')).toBe('0e-2');
});

test('zero is an amount, not an empty, malformed or out-of-range input', () => {
  expect(display('0', quotes, 'USD', 'EUR')).toBe('€0.00');
  expect(display('90071992547409.91', quotes, 'USD', 'EUR')).toBe('€90,071,992,547,409.91');
  for (const value of ['', ' ', '-1', '1e2', '1.234', '1,000.00', '90071992547409.92']) {
    expect(convert(value, quotes, 'EUR', 'USD')).toBeNull();
  }
});
