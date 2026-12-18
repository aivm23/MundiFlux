export const currencies = ['EUR', 'USD', 'CHF', 'GBP', 'JPY', 'CNY', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK'] as const;
export type Currency = typeof currencies[number];
export type Quotes = Record<Currency, string>;

export function exchange(q: Quotes, from: Currency, to: Currency) {
  return Number(q[to]) / Number(q[from]);
}

// A quote is units per EUR, so its reciprocal measures the value of one unit.
export function levels(start: Quotes, end: Quotes) {
  const logs = currencies.map(c => Math.log(Number(start[c]) / Number(end[c])));
  const mean = logs.reduce((sum, n) => sum + n, 0) / currencies.length;
  const result = {} as Record<Currency, number>;
  currencies.forEach((c, i) => { result[c] = 100 * Math.exp(logs[i] - mean); });
  return result;
}

// Input validation and exact comparisons must use the same decimal scale.
export const quoteDecimals = 8;
export function units(value: string) {
  const [integer, fraction = ''] = value.split('.');
  return BigInt(integer + fraction.padEnd(quoteDecimals, '0'));
}

export function ranking(start: Quotes, end: Quotes) {
  const index = levels(start, end);
  const values = currencies.map(code => ({ code, a: units(start[code]), b: units(end[code]) }));
  return values.map(({ code, a, b }) => {
    let wins = 0, rank = 1;
    for (const other of values) {
      const difference = a * other.b - b * other.a;
      if (difference > 0n) wins++;
      if (difference < 0n) rank++;
    }
    return { code, rank, wins, level: index[code] };
  }).sort((x, y) => x.rank - y.rank || x.code.localeCompare(y.code));
}
