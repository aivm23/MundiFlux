import { expect, test } from 'vitest';
import { currencies, levels, type Quotes } from '../src/lib/fx.ts';
import { dispersion } from '../src/lib/analysis.ts';

const quotes = (values: number[]) => Object.fromEntries(currencies.map((c, i) => [c, String(values[i])])) as Quotes;
const first = quotes(currencies.map(() => 1));
const last = [1, 4, 2, 8, 5, 3, 7, 6, 10, 11, 9];

test('dispersion and the central range are zero when all currencies start together', () => {
  expect(dispersion(levels(first, first))).toEqual({ rms: 0, iqr: 0 });
});

test('all eleven unrounded log levels match the bilateral Decimal oracle in either numeraire', () => {
  for (const multiplier of [1, 31]) {
    const current = levels(first, quotes(last.map(x => x * multiplier)));
    const { rms, iqr } = dispersion(current);
    expect(rms).toBeCloseTo(0.7104347468840895, 12);
    expect(iqr).toBeCloseTo(0.8958797346140275, 12);
  }
});
