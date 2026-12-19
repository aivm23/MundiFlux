import { isTargetSession } from './target.ts';
import { currencies, type Currency } from './fx.ts';

export function dispersion(current: Record<Currency, number>) {
  const logs = currencies.map(c => Math.log(current[c] / 100)).sort((a, b) => a - b);
  const rms = Math.sqrt(logs.reduce((sum, g) => sum + g * g, 0) / logs.length);
  // Linear quantiles at (n - 1) p: positions 2.5 and 7.5 for MF11, zero-based.
  const iqr = (logs[7] + logs[8] - logs[2] - logs[3]) / 2;
  return { rms, iqr };
}

type Point = Record<Currency, number>;
type DailySample = Point | null | string;
const noise = 8 * Number.EPSILON;

// Only inspect the requested window: a gap before it does not invalidate it.
function firstGap(days: string[], start: number, end: number) {
  const date = new Date(days[start]);
  for (let i = start; i <= end; i++) {
    const day = days[i];
    if (i > start && day <= days[i - 1]) return { at: i, day };
    while (date.toISOString().slice(0, 10) < day) {
      date.setUTCDate(date.getUTCDate() + 1);
      if (isTargetSession(date)) break;
    }
    const expected = date.toISOString().slice(0, 10);
    if (expected !== day || !isTargetSession(date)) return { at: i, day: expected };
  }
}

function dailyChange(series: Point[], k: number, code: Currency) {
  return Math.log(series[k][code] / series[k - 1][code]);
}

// series starts at the selected base; series[k] belongs to days[base + k] in the full calendar.
// Each cursor reads its own prefix, never a later session.
// null: too few returns; ISO date: first break in the common TARGET calendar.
export function dailyVolatility(series: Point[], days: string[], base: number) {
  const mean = new Float64Array(currencies.length);
  const squares = new Float64Array(currencies.length);
  const gap = firstGap(days, base, base + series.length - 1);
  return series.map((_, k): DailySample => {
    if (gap && base + k >= gap.at) return gap.day;
    if (!k) return null;

    const values = {} as Record<Currency, number>;
    currencies.forEach((code, i) => {
      const change = dailyChange(series, k, code);
      const delta = change - mean[i];
      mean[i] += delta / k;
      squares[i] += delta * (change - mean[i]);
      if (k >= 2) values[code] = Math.sqrt(squares[i] / (k - 1));
    });
    if (k < 2) return null;

    // Ratios of floating-point levels can split a tie, even at zero.
    // Anchor each group once; never round returns or feed a tie back into the variance.
    let anchor = 0;
    for (const code of [...currencies].sort((a, b) => values[a] - values[b])) {
      const sigma = values[code];
      if (sigma - anchor > noise * Math.max(1, sigma)) anchor = sigma;
      values[code] = anchor;
    }
    return values;
  });
}

export const correlationWindow = 60;
export const correlationWindows = [correlationWindow, 120, 252] as const;
export type CorrelationWindow = typeof correlationWindows[number];

type CorrelationSample =
  | { missing: number }
  | { gap: string }
  | { start: string; end: string; matrix: (number | null)[][] };

// base and at index the full calendar; series[0] is the level at base.
export function correlations(series: Point[], days: string[], base: number, at: number,
  size: CorrelationWindow = correlationWindow): CorrelationSample {
  const start = at - size;
  if (start < base) return { missing: base - start };
  const gap = firstGap(days, start, at);
  if (gap) return { gap: gap.day };

  // Pearson is the dot product of centered, unit-length return vectors.
  const vectors = currencies.map(code => {
    const changes = Float64Array.from({ length: size },
      (_, i) => dailyChange(series, start - base + i + 1, code));
    const mean = changes.reduce((sum, x) => sum + x, 0) / size;
    const centered = changes.map(x => x - mean);
    const norm = Math.hypot(...centered);
    if (norm <= noise * Math.sqrt(size - 1)) return null;
    return centered.map(x => x / norm);
  });

  const matrix = currencies.map(() => Array<number | null>(currencies.length).fill(null));
  vectors.forEach((x, i) => {
    if (!x) return;
    matrix[i][i] = 1;
    for (let j = 0; j < i; j++) {
      const y = vectors[j];
      if (!y) continue;
      const rho = x.reduce((sum, v, k) => sum + v * y[k], 0);
      matrix[i][j] = matrix[j][i] = Math.max(-1, Math.min(1, rho));
    }
  });
  return { start: days[start], end: days[at], matrix };
}
