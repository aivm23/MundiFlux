import { isTargetSession } from './target.ts';
import { inEdition } from './view.ts';

export function purchaseSession(days: string[], requested: string) {
  if (!inEdition(days, requested)) return null;
  const i = days.findLastIndex(day => day <= requested);
  const date = new Date(requested);
  while (date.toISOString().slice(0, 10) > days[i]) {
    if (isTargetSession(date) !== false) return null;
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return i;
}

// Both rates are euros per unit of the asset currency. Round only for display.
export function liquidation(initial: number, current: number, entry: number, exit: number) {
  if (initial <= 0 || current < 0 || entry <= 0 || exit <= 0) return null;
  const cost = initial * entry;
  const constant = current * entry;
  const proceeds = current * exit;
  const result = {
    cost, constant, proceeds,
    assetGain: constant - cost,
    currencyEffect: proceeds - constant,
    gain: proceeds - cost,
    factor: proceeds / cost,
    breakEvenFactor: entry / exit
  };
  return Object.values(result).every(Number.isFinite) ? result : null;
}
