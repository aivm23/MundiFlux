import { currencies, type Currency } from './fx.ts';

export type Selection = { from: Currency; to: Currency; base: number; at: number };
export const periods = ['1M', '6M', '1A', '5A', '10A', 'Máx.'] as const;
export type Period = typeof periods[number];

export function startOf(days: string[], period: Period) {
  if (period === 'Máx.') return 0;
  const target = new Date(days.at(-1)!);
  const months = parseInt(period) * (period.endsWith('A') ? 12 : 1);
  const day = target.getUTCDate();
  target.setUTCMonth(target.getUTCMonth() - months + 1, 0);
  target.setUTCDate(Math.min(day, target.getUTCDate()));
  const cutoff = target.toISOString().slice(0, 10);
  return Math.max(0, days.findLastIndex(d => d <= cutoff));
}

export function encode(selection: Selection, days: string[], edition: string) {
  const { from, to, base, at } = selection;
  return '#' + new URLSearchParams({ v: '1', set: 'MF11', method: '1.0', view: 'strength',
    pair: `${from}-${to}`, base: days[base], from: days[base], to: days.at(-1)!, at: days[at], edition });
}

function currency(value: string): value is Currency {
  return currencies.some(c => c === value);
}

export function decode(hash: string, days: string[], edition: string): Selection | null {
  if (!hash) return { from: 'CHF', to: 'EUR', base: startOf(days, '10A'), at: days.length - 1 };
  const params = new URLSearchParams(hash.slice(1));
  const [from, to] = (params.get('pair') ?? '').split('-');
  const base = days.indexOf(params.get('base') ?? '');
  const at = days.indexOf(params.get('at') ?? '');
  if (!currency(from) || !currency(to) || from === to || base < 0 || base >= days.length - 1 || at < base) return null;
  const result = { from, to, base, at };
  const expected = new URLSearchParams(encode(result, days, edition).slice(1));
  params.sort();
  expected.sort();
  return params.toString() === expected.toString() ? result : null;
}
