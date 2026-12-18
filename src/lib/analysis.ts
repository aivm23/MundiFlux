import { isTargetSession } from './target.ts';
import { currencies, type Currency } from './fx.ts';

export function dispersion(current: Record<Currency, number>) {
  const logs = currencies.map(c => Math.log(current[c] / 100)).sort((a, b) => a - b);
  const rms = Math.sqrt(logs.reduce((sum, g) => sum + g * g, 0) / logs.length);
  // Linear quantiles at (n - 1) p: positions 2.5 and 7.5 for MF11, zero-based.
  const iqr = (logs[7] + logs[8] - logs[2] - logs[3]) / 2;
  return { rms, iqr };
}

type DailySample = Record<Currency, number> | null | string;

// series starts at the selected base; series[k] belongs to days[base + k] in the full calendar.
// Each cursor reads its own prefix, never a later session.
// null: too few returns; ISO date: first break in the common TARGET calendar.
export function dailyVolatility(series: Record<Currency, number>[], days: string[], base: number) {
  const mean = new Float64Array(currencies.length);
  const squares = new Float64Array(currencies.length);
  const date = new Date(days[base]);
  let gap: string | undefined;
  return series.map((point, k): DailySample => {
    if (gap) return gap;
    const day = days[base + k];
    if (k && day <= days[base + k - 1]) {
      gap = day;
      return gap;
    }
    while (date.toISOString().slice(0, 10) < day) {
      date.setUTCDate(date.getUTCDate() + 1);
      if (isTargetSession(date)) break;
    }
    const expected = date.toISOString().slice(0, 10);
    if (expected !== day || !isTargetSession(date)) {
      gap = expected;
      return gap;
    }
    if (!k) return null;

    const values = {} as Record<Currency, number>;
    currencies.forEach((code, i) => {
      const change = Math.log(point[code] / series[k - 1][code]);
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
      if (sigma - anchor > 8 * Number.EPSILON * Math.max(1, sigma)) anchor = sigma;
      values[code] = anchor;
    }
    return values;
  });
}
