import { currencies, type Currency } from './fx.ts';

export type Selection = { from: Currency; to: Currency; base: number; end?: number; at: number; crosses?: boolean };
export const periods = ['1M', '6M', '1A', '5A', '10A', 'Máx.'] as const;
export type Period = typeof periods[number];

export type Pair = Pick<Selection, 'from' | 'to'>;

// Choosing the other side swaps the pair instead of comparing a currency with itself.
export function withCurrency({ from, to }: Pair, side: keyof Pair, code: Currency): Pair {
  if (code === (side === 'from' ? to : from)) return { from: to, to: from };
  return { from, to, [side]: code };
}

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

export function inEdition(days: string[], value: string) {
  if (!days.length || value.length !== 10 || value < days[0] || value > days.at(-1)!) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function rangeIssue(days: string[], start: string, finish: string) {
  if (!start || !finish) return 'incomplete';
  if (!inEdition(days, start) || !inEdition(days, finish)) return 'outside';
  if (start > finish) return 'order';
  return null;
}

export function resolveRange(days: string[], start: string, finish: string) {
  if (rangeIssue(days, start, finish)) return null;
  const base = days.findLastIndex(day => day <= start);
  const end = days.findLastIndex(day => day <= finish);
  return base < end ? { base, end } : null;
}

// The last session is implicit in memory; v1 links always spell out its date.
export function normalizeEnd(selection: Selection, days: string[]): Selection {
  if (selection.end !== days.length - 1) return selection;
  const { end, ...rest } = selection;
  return rest;
}

export function encode(selection: Selection, days: string[], edition: string) {
  const { from, to, base, at } = selection;
  return '#' + new URLSearchParams({ v: '1', set: 'MF11', method: '1.0', view: selection.crosses ? 'crosses' : 'strength',
    pair: `${from}-${to}`, base: days[base], from: days[base], to: days[selection.end ?? days.length - 1], at: days[at], edition });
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
  const end = days.indexOf(params.get('to') ?? '');
  if (!currency(from) || !currency(to) || from === to || base < 0 || end <= base || at < base || at > end) return null;
  const result = normalizeEnd({ from, to, base, at, end }, days);
  if (params.get('view') === 'crosses') result.crosses = true;
  const expected = new URLSearchParams(encode(result, days, edition).slice(1));
  params.sort();
  expected.sort();
  return params.toString() === expected.toString() ? result : null;
}
