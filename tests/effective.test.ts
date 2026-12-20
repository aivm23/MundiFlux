import { hash } from 'node:crypto';
import { expect, test } from 'vitest';
import { bis } from '../src/lib/bis-eer.ts';
import { effectiveRates } from '../src/lib/effective.ts';
import { euroBaskets } from '../src/lib/euro-baskets.ts';
import { eurSek } from '../src/lib/eurostat.ts';

test('the BIS snapshot preserves all 22 monthly broad indices in currency order', () => {
  expect(bis.capturedAt).toBe('2026-12-19T22:47:57.466Z');
  const months = Array.from({ length: 260 }, (_, i) => new Date(Date.UTC(2005, 3 + i, 1)).toISOString().slice(0, 7));
  expect(bis.months.map(row => row.month)).toEqual(months);

  // Independent CSV projection: YYYY-MM ISO-currency NEER REER, two decimals, sorted by month and code.
  const lines: string[] = [];
  for (const [i, month] of months.entries()) {
    const rows = i === 0 ? effectiveRates(month, months[1]) : effectiveRates(months[0], month);
    const endpoint = i === 0 ? 'start' : 'end';
    for (const { code, nominal, real } of rows) {
      lines.push(`${month} ${code} ${nominal[endpoint].toFixed(2)} ${real[endpoint].toFixed(2)}`);
    }
  }
  expect(lines).toHaveLength(2860);
  expect(hash('sha256', lines.join('\n'))).toBe('58c3ca9bfc6b6309b0cccdd5d9ac68605cf0662abe708cd6e102f907cc111a34');
});

test('nominal and real changes use their own monthly levels, even with opposite signs', () => {
  const rows = effectiveRates('2026-10', '2026-11');
  expect(rows.find(row => row.code === 'JPY')).toEqual({
    code: 'JPY',
    nominal: { start: 69.25, end: 69.1, factor: 69.1 / 69.25 },
    real: { start: 66.97, end: 67.18, factor: 67.18 / 66.97 }
  });
  expect(rows.find(row => row.code === 'EUR')?.nominal.factor).toBeCloseTo(106.73 / 107.37, 12);
});

test('the fixed euro example matches both BIS indices for the Eurostat months', () => {
  const [from, to] = eurSek.fx;
  const euro = effectiveRates(from.month, to.month).find(row => row.code === 'EUR')!;
  expect(euroBaskets.bis).toEqual({
    source: bis.source, capturedAt: bis.capturedAt,
    nominal: euro.nominal.factor, real: euro.real.factor
  });
});

test('only two available months in chronological order can be compared', () => {
  expect(effectiveRates('2026-11', '2026-12')).toEqual([]);
  expect(effectiveRates('2005-03', '2026-11')).toEqual([]);
  expect(effectiveRates('2026-11', '2026-11')).toEqual([]);
  expect(effectiveRates('2026-11', '2026-10')).toEqual([]);
});
