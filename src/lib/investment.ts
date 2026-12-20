import { units } from './fx.ts';
import { amount, decimal, fraction } from './money.ts';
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

// Keep both ECB quotes: their ratio may have no finite decimal expansion.
type Rate = number | { assetPerEuro: string; settlementPerEuro: string };

function rate(value: Rate) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? fraction(value) : null;
  const asset = units(value.assetPerEuro);
  const settlement = units(value.settlementPerEuro);
  return asset > 0n && settlement > 0n ? [settlement, asset] : null;
}

export function liquidation(initial: string | number, current: string | number, entry: Rate, exit: Rate) {
  const a = amount(initial), b = amount(current);
  const start = rate(entry), end = rate(exit);
  if (!a || !a[0] || !b || !start || !end) return null;

  // Bring amounts and rates to common denominators before taking differences.
  const paid = a[0] * b[1], held = b[0] * a[1];
  const buy = start[0] * end[1], sell = end[0] * start[1];
  const divisor = a[1] * b[1] * start[1] * end[1];
  const cost = paid * buy, constant = held * buy, proceeds = held * sell;
  const values = {
    cost, constant, proceeds,
    assetGain: constant - cost,
    currencyEffect: proceeds - constant,
    gain: proceeds - cost
  };
  // Preserve exact whole amounts even when both products exceed Number.MAX_SAFE_INTEGER.
  const numeric = (value: bigint) => value % divisor === 0n
    ? Number(value / divisor)
    : Number(value) / Number(divisor);
  const result = {
    cost: numeric(cost), constant: numeric(constant), proceeds: numeric(proceeds),
    assetGain: numeric(values.assetGain), currencyEffect: numeric(values.currencyEffect), gain: numeric(values.gain),
    factor: Number(proceeds) / Number(cost),
    breakEvenFactor: Number(buy) / Number(sell)
  };
  if (!Object.values(result).every(Number.isFinite)) return null;
  return {
    ...result,
    amount: (field: keyof typeof values, places: 0 | 2 = 2) => decimal(values[field], divisor, places),
    returnRate: decimal(values.gain, cost, 4),
    breakEvenRate: decimal(buy - sell, sell, 4)
  };
}
