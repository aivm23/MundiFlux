import { currencies, type Currency } from './fx.ts';

export function dispersion(current: Record<Currency, number>) {
  const logs = currencies.map(c => Math.log(current[c] / 100)).sort((a, b) => a - b);
  const rms = Math.sqrt(logs.reduce((sum, g) => sum + g * g, 0) / logs.length);
  // Linear quantiles at (n - 1) p: positions 2.5 and 7.5 for MF11, zero-based.
  const iqr = (logs[7] + logs[8] - logs[2] - logs[3]) / 2;
  return { rms, iqr };
}
