import { expect, test } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import * as fc from 'fast-check';
import { currencies, levels, ranking, exchange, type Quotes } from '../src/lib/fx.ts';
import { digest, identifyHistory, readHistory } from '../src/lib/ecb.ts';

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
  const tied = ranking({ ...initial, CHF: '0.10000000', USD: '0.5' }, { ...initial, CHF: '0.04', USD: '0.20000000' });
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

const earlier = row.replace('04-03', '04-02');
const first = row.replace('04-03', '04-01');
const columns = 'Columnas del BCE incompletas o duplicadas.';
const invalidRow = 'Fecha, orden o fila del BCE no válidos.';

test.each([
  [columns, header.replace('USD', 'OLD'), row, earlier],
  [columns, header + 'USD', row + '1', earlier + '1'],
  ['Cotización del BCE no válida: USD, 2026-04-03.', header, row.replace('1.2', '0'), earlier],
  ['Cotización del BCE no válida: CHF, 2026-04-03.', header, row.replace('0.9000', '0.123456789'), earlier],
  [invalidRow, header, row.replace('04-03', '04-31'), earlier, first],
  [invalidRow, header, row, row, earlier],
  [invalidRow, header, earlier, row, first],
  ['Sin suficientes sesiones comunes del BCE.', header, row]
])('reject the specific fault before using a batch: %#', async (error, ...lines) => {
  const data = zip(...lines);
  await expect(readHistory(data, await digest(data))).rejects.toThrow(error);
});

test('an oversized archive keeps the rejection used by the pilot and prerender', async () => {
  await expect(identifyHistory(new Uint8Array(2_000_001)))
    .rejects.toThrow('No coincide la huella de la edición del BCE.');
});

test('an original gets an identity at intake and an independent check on replay', async () => {
  const data = zip(header, row.replace('0.9000', '0.90000000'), earlier);
  const edition = await identifyHistory(data);
  expect(edition.id).toBe(await digest(data));
  expect(edition.sessions[1].quotes.CHF).toBe('0.90000000');
  expect(await readHistory(data, edition.id)).toEqual(edition.sessions);
  await expect(readHistory(zip(header, row, earlier), edition.id)).rejects.toThrow('No coincide la huella');
});
