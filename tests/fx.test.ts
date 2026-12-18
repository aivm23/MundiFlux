import { expect, test } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import * as fc from 'fast-check';
import { currencies, levels, ranking, exchange, type Quotes } from '../src/lib/fx.ts';
import { digest, readHistory } from '../src/lib/ecb.ts';

const initial = Object.fromEntries(currencies.map(code => [code, '1'])) as Quotes;

test('all eleven members, including the measured currency, contribute to base 100', () => {
  expect(Object.values(levels(initial, initial))).toEqual(Array(11).fill(100));
  const now = { ...initial, CHF: '0.8' };
  const index = levels(initial, now);
  expect(index.CHF).toBeCloseTo(100 * 1.25 ** (10 / 11), 11);
  expect(index.EUR).toBeCloseTo(100 * 1.25 ** (-1 / 11), 11);
  expect(exchange(now, 'CHF', 'EUR')).toBe(1.25);
  expect(ranking(initial, now)[0]).toMatchObject({ code: 'CHF', wins: 10, rank: 1 });
});

test('index ratios reproduce the bilateral factor regardless of numeraire', () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 10000 }), { minLength: 11, maxLength: 11 }),
    values => {
      const quotes = (unit: number) => Object.fromEntries(currencies.map((c, i) => [c, String(values[i] * unit)])) as Quotes;
      const a = levels(initial, quotes(1));
      const b = levels(initial, quotes(31));
      for (const code of currencies) {
        expect(b[code] / a[code]).toBeCloseTo(1, 12);
        expect((a[code] / a.CHF) / exchange(quotes(1), code, 'CHF')).toBeCloseTo(1, 12);
      }
    }));
});

test('decimal ties share a place without counting each other as wins', () => {
  const tied = ranking({ ...initial, CHF: '0.1', USD: '0.5' }, { ...initial, CHF: '0.04', USD: '0.2' });
  expect(tied.slice(0, 2)).toMatchObject([{ code: 'CHF', rank: 1, wins: 9 }, { code: 'USD', rank: 1, wins: 9 }]);
  expect(tied[2]).toMatchObject({ rank: 3, wins: 0 });
});

const header = 'Date,USD,CHF,GBP,JPY,CNY,CAD,AUD,NZD,SEK,NOK,';
const row = '2026-04-03,1.2,0.9000,0.8,163,7,1.5,1.6,1.9,10,11,';
const zip = (...lines: string[]) => zipSync({ 'eurofxref-hist.csv': strToU8(lines.join('\r\n')) });

test('verify the original, keep decimal literals and only return ascending common sessions', async () => {
  const data = zip(header, row, row.replace('03,', '02,').replace(',7,', ',N/A,'), row.replace('03,', '01,'));
  const id = await digest(data);
  expect(id).toMatch(/^[a-f0-9]{64}$/);
  expect(await readHistory(data, id)).toMatchObject([
    { date: '2026-04-01', quotes: { EUR: '1', CHF: '0.9000' } },
    { date: '2026-04-03', quotes: { USD: '1.2', NOK: '11' } }
  ]);
  await expect(readHistory(zip(header, row), id)).rejects.toThrow(/huella/);
});

test.each([
  [header.replace('USD', 'GBP'), row], [header, row.replace('1.2', '0')],
  [header, row.replace('04-03', '02-31')], [header, row, row], [header, row, row.replace('03,', '04,')]
])('reject invalid columns, rates, dates or order before using a batch: %#', async (...lines) => {
  const data = zip(...lines);
  await expect(readHistory(data, await digest(data))).rejects.toThrow(/BCE/);
});
