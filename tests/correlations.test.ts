import { assert, expect, test } from 'vitest';
import { correlations } from '../src/lib/analysis.ts';
import { isTargetSession } from '../src/lib/target.ts';
import { currencies, type Currency } from '../src/lib/fx.ts';

// Weekdays from Monday 5 January through Thursday 2 April 2026, before Good Friday.
const days = Array.from({ length: 64 }, (_, i) =>
  new Date(Date.UTC(2026, 0, 5 + i + 2 * Math.floor(i / 5))).toISOString().slice(0, 10));

// Two orthogonal patterns of changes (+−+− and ++−−) with equal variance.
// Their linear combinations have a known correlation: the cosine between the weight vectors.
const weights = [[1, 0], [2, 0], [-1, 0], [0, 1], [0, 0], [1, 1], [1, -1], [-2, 1], [1, 2], [2, 3], [-3, 2]];
const series = Array.from({ length: 61 }, (_, i) => Object.fromEntries(currencies.map((code, j) => {
  const [a, b] = weights[j];
  const exponent = a * (i % 2) + b * [0, 1, 2, 1][i % 4];
  return [code, 100 * 1.01 ** exponent];
})) as Record<Currency, number>);

test('the cursor and selected base bound the 60 changes, even with more history on both sides', () => {
  expect(correlations(series, days, 2, 2)).toEqual({ missing: 60 });
  expect(correlations(series, days, 2, 61)).toEqual({ missing: 1 });
  const exact = correlations(series, days, 2, 62);
  assert('matrix' in exact);
  expect([exact.start, exact.end]).toEqual([days[2], days[62]]);
  const extreme = { ...series[0], EUR: 500 };
  expect(correlations([series[0], extreme, ...series, extreme], days, 0, 62)).toEqual(exact);
});

test('all 121 cells use returns, not levels; a constant series is unavailable even on the diagonal', () => {
  const sample = correlations(series, days, 0, 60);
  assert('matrix' in sample);
  expect(sample.matrix).toHaveLength(11);
  weights.forEach(([a, b], i) => weights.forEach(([c, d], j) => {
    const rho = sample.matrix[i][j];
    expect(rho).toBe(sample.matrix[j][i]);
    const norm = Math.hypot(a, b) * Math.hypot(c, d);
    if (!norm) expect(rho).toBeNull();
    else expect(rho).toBeCloseTo((a * c + b * d) / norm, 12);
  }));
});

test('a missing common session blocks the entire matrix only while inside the window', () => {
  const gap = days.toSpliced(1, 1);
  expect(correlations(series, gap, 0, 60)).toEqual({ gap: days[1] });
  const after = correlations([series[0], ...series], gap, 0, 61);
  assert('matrix' in after);
  expect([after.start, after.end]).toEqual([days[2], days[62]]);
});

test.each([120, 252] as const)('Pearson uses exactly %i changes and rejects shorter or broken windows', size => {
  const dates = Array.from({ length: 370 }, (_, i) => new Date(Date.UTC(2025, 0, i + 1)))
    .filter(isTargetSession).map(day => day.toISOString().slice(0, 10));
  const points = Array.from({ length: size + 3 }, (_, i) => series[i % 4]);
  expect(correlations(points, dates, 1, size, size)).toEqual({ missing: 1 });
  const result = correlations(points, dates, 1, size + 1, size);
  assert('matrix' in result);
  expect([result.start, result.end]).toEqual([dates[1], dates[size + 1]]);
  expect(result.matrix[0][5]).toBeCloseTo(Math.SQRT1_2, 12);
  expect(result.matrix[4][4]).toBeNull();
  const interrupted = dates.toSpliced(3, 1);
  expect(correlations(points, interrupted, 1, size + 1, size)).toEqual({ gap: dates[3] });
  expect(correlations(points, interrupted, 1, size + 1)).toEqual(correlations(points, interrupted, 1, size + 1, 60));
});
