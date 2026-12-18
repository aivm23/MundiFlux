import { assert, expect, test } from 'vitest';
import { currencies, levels, type Quotes } from '../src/lib/fx.ts';
import { dailyVolatility, dispersion } from '../src/lib/analysis.ts';
import { isTargetSession } from '../src/lib/target.ts';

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

// The two consecutive daily returns exercise the sample (k - 1) denominator.
test('all currencies use the same unrounded daily log returns, including across a weekend', () => {
  const mid = quotes(currencies.map((_, i) => i + 1));
  const series = [first, mid, quotes(last)].map(row => levels(first, row));
  const samples = dailyVolatility(series, ['2015-01-15', '2015-01-16', '2015-01-19', '2015-01-20'], 1);
  expect(samples.slice(0, 2)).toEqual([null, null]);
  const oracle = [1.125090960384722, 1.125090960384722, 0.061547633694809, 0.634961888650448,
    0.012953501396151, 0.632003382295919, 0.250875301592016, 0.548718199074553,
    0.354080302948504, 0.435688098674678, 0.712372657132880];
  const sample = samples[2];
  assert(typeof sample === 'object' && sample !== null);
  currencies.forEach((code, i) => expect(sample[code]).toBeCloseTo(oracle[i], 12));
  expect(sample.EUR).toBe(sample.USD);
});

test('constant proportional moves give zero volatility to all eleven currencies', () => {
  const days = ['2026-04-13', '2026-04-14', '2026-04-15'];
  const series = ['1', '1.0001', '1.00020001'].map(USD => levels(first, { ...first, USD }));
  expect(dailyVolatility(series, days, 0)).toEqual([
    null, null, Object.fromEntries(currencies.map(code => [code, 0]))
  ]);
});

test('TARGET closures preserve a flat sample; a missing session breaks it, not the earlier readings', () => {
  const days = ['2015-04-01', '2015-04-02', '2015-04-07', '2015-04-09', '2015-04-10'];
  const samples = dailyVolatility(days.map(() => levels(first, first)), days, 0);
  expect(samples[2]).toEqual(Object.fromEntries(currencies.map(c => [c, 0])));
  expect(samples.slice(3)).toEqual(['2015-04-08', '2015-04-08']);
});

test('a repeated close is not a second daily change', () => {
  const days = ['2026-04-13', '2026-04-14', '2026-04-14', '2026-04-15'];
  expect(dailyVolatility(days.map(() => levels(first, first)), days, 0))
    .toEqual([null, null, '2026-04-14', '2026-04-14']);
});

test('an unreviewed year is not a known TARGET holiday', () => {
  expect(isTargetSession(new Date('2027-12-25'))).toBe(false);
  expect(isTargetSession(new Date('2028-01-03'))).toBeUndefined();
  const days = ['2027-12-30', '2027-12-31', '2028-01-03'];
  expect(dailyVolatility(days.map(() => levels(first, first)), days, 0))
    .toEqual([null, null, '2028-01-03']);
});
