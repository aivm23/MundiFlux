import { bis } from './bis-eer.ts';
import { currencies, type Currency } from './fx.ts';

const area = {
  AUD: 'AU', CAD: 'CA', CHF: 'CH', CNY: 'CN', EUR: 'XM', GBP: 'GB',
  JPY: 'JP', NOK: 'NO', NZD: 'NZ', SEK: 'SE', USD: 'US'
} as const satisfies Record<Currency, string>;

function movement(start: number, end: number) {
  return { start, end, factor: end / start };
}

export function effectiveRates(from: string, to: string) {
  const a = bis.months.find(row => row.month === from);
  const b = bis.months.find(row => row.month === to);
  if (!a || !b || from >= to) return [];

  return currencies.toSorted().map(code => {
    const key = area[code];
    return {
      code,
      nominal: movement(a.N[key], b.N[key]),
      real: movement(a.R[key], b.R[key])
    };
  });
}
