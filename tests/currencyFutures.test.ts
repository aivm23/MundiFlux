import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { contracts, futures, netPositions, readCurrencyFutures } from '../src/lib/currencyFutures.ts';
import { readFuturesProjection } from '../src/lib/currencyFuturesData.ts';

const markets = [
  ['EUR', '099741', 'EURO FX'], ['GBP', '096742', 'BRITISH POUND'], ['CHF', '092741', 'SWISS FRANC'],
  ['JPY', '097741', 'JAPANESE YEN'], ['AUD', '232741', 'AUSTRALIAN DOLLAR'], ['NZD', '112741', 'NZ DOLLAR'],
  ['CAD', '090741', 'CANADIAN DOLLAR']
] as const;
const keys = ['dealer', 'assetManager', 'leveragedFunds', 'otherReportables', 'nonReportables'] as const;
const groups = (nets: number[]) => keys.map((key, i) => ({ key, net: nets[i] }));
type PublishedRow = {
  currency: (typeof markets)[number][0]; date: string; openInterest: number; groups: ReturnType<typeof groups>;
};
const start = '2022-01-04';
const end = '2022-01-11';
const accessed = '2022-01-15';
const published = [end, start].flatMap(date => markets.map(([currency]) => ({
  currency, date, openInterest: date === start ? 22 : 31,
  groups: groups(date === start ? [-3, 6, -1, -1, -1] : [-4, 3, 4, -2, -1])
})));
const synthetic = (rows: PublishedRow[]) => ({ through: end, accessed, data: JSON.stringify(rows) });

test('the projected reader indexes actual cuts by currency and only exposes signed nets', () => {
  const sample = readFuturesProjection(synthetic(published));
  expect(sample.dates).toEqual([start, end]);
  expect([sample.through, sample.accessed]).toEqual([end, accessed]);
  expect(sample.at('EUR', start)).toEqual({ code: '099741', date: start, openInterest: 22, groups: groups([-3, 6, -1, -1, -1]) });
  expect(sample.at('JPY', end)).toEqual({ code: '097741', date: end, openInterest: 31, groups: groups([-4, 3, 4, -2, -1]) });
  expect(sample.at('NZD', '2022-01-05')).toBeUndefined();
});

test.each([
  ['a missing currency', published.slice(1), 'Incomplete TFF projection'],
  ['a duplicate observation', [...published, published[0]], 'Duplicate TFF projection'],
  ['an invalid report date', [{ ...published[0], date: '2022-02-29' }, ...published.slice(1)], 'Invalid TFF projection observation'],
  ['out-of-order groups', [{ ...published[0], groups: [...published[0].groups].reverse() }, ...published.slice(1)], 'Invalid TFF projection groups'],
  ['unreconciled nets', [{ ...published[0], groups: groups([-4, 3, 5, -2, -1]) }, ...published.slice(1)], 'Invalid TFF projection groups'],
  ['insufficient open interest', [{ ...published[0], openInterest: 6 }, ...published.slice(1)], 'Invalid TFF projection groups']
] as const)('rejects a projection with %s rather than presenting a partial cut', (_reason, rows, message) => {
  expect(() => readFuturesProjection(synthetic([...rows]))).toThrow(message);
  expect(readFuturesProjection(synthetic(published)).dates).toEqual([start, end]);
});

test('rejects a non-string access date even when it coerces to an ISO date', () => {
  const input = JSON.parse(JSON.stringify({ ...synthetic(published), accessed: ['2028-01-05'] }));
  expect(() => readFuturesProjection(input)).toThrow(new Error('Invalid TFF projection dates'));
  expect(input.accessed).toEqual(['2028-01-05']);
});

test('rejects inconsistent projection provenance', () => {
  expect(() => readFuturesProjection({ ...synthetic(published), accessed: start })).toThrow('Invalid TFF projection dates');
  expect(() => readFuturesProjection({ ...synthetic(published), through: start })).toThrow('Unexpected TFF projection latest report');
});

const approved: { through: string; accessed: string; data: string } = JSON.parse(
  readFileSync(new URL('../src/lib/markets/futures.json', import.meta.url), 'utf8')
);
const approvedRows: PublishedRow[] = JSON.parse(approved.data);
const dates = [...new Set(approvedRows.map(row => row.date))].sort();

test('the live reader exposes the approved ten cuts and exact net positions for all seven futures-only contracts', () => {
  expect(approvedRows).toHaveLength(70);
  expect(dates).toHaveLength(10);
  expect(futures.dates).toEqual(dates);
  expect([futures.through, futures.accessed]).toEqual([dates[9], approved.accessed]);
  expect(futures.through).toBe(approved.through);
  expect(contracts.map(({ currency, code, market }) => [currency, code, market])).toEqual(markets);
  for (const date of dates) {
    for (const [currency, code] of markets) {
      const matches = approvedRows.filter(row => row.currency === currency && row.date === date);
      expect(matches, `${currency} ${date}`).toHaveLength(1);
      const [expected] = matches;
      expect(Object.keys(expected).sort()).toEqual(['currency', 'date', 'groups', 'openInterest']);
      expect(expected.groups.map(({ key }) => key)).toEqual(keys);
      expect(expected.groups.every(group => Object.keys(group).sort().join(',') === 'key,net')).toBe(true);
      expect(expected.groups.reduce((sum, { net }) => sum + net, 0)).toBe(0);
      expect(futures.at(currency, date)).toEqual({ code, date, openInterest: expected.openInterest, groups: expected.groups });
    }
  }
  expect(futures.at('EUR', '1900-01-01')).toBeUndefined();
});

test('the real EUR comparison uses each report’s denominator and chronological differences in either selection order', () => {
  const first = approvedRows.find(row => row.currency === 'EUR' && row.date === dates[0])!;
  const last = approvedRows.find(row => row.currency === 'EUR' && row.date === dates[9])!;
  const earlier = futures.at('EUR', first.date)!;
  const later = futures.at('EUR', last.date)!;
  const result = netPositions(later, earlier);
  expect(result).toEqual(netPositions(earlier, later));
  expect([result.earlier.date, result.later?.date]).toEqual([first.date, last.date]);
  expect(result.rows).toEqual(first.groups.map(({ key, net }, i) => {
    const lastNet = last.groups[i].net;
    const share = net / first.openInterest;
    const lastShare = lastNet / last.openInterest;
    return { key, start: { net, share }, end: { net: lastNet, share: lastShare },
      change: { net: lastNet - net, percentagePoints: (lastShare - share) * 100 } };
  }));
  expect(netPositions(later, futures.at('JPY', first.date))).toEqual(netPositions(later));
  expect(netPositions(later, later)).toEqual(netPositions(later));
});

test('percentage-point changes use unrounded endpoint shares', () => {
  const sample = readFuturesProjection(synthetic(published));
  const change = netPositions(sample.at('EUR', start)!, sample.at('EUR', end)!).rows[0].change;
  expect(change?.net).toBe(-1);
  // Subtracting the displayed endpoint percentages would give +0.74 pp.
  expect(change?.percentagePoints?.toFixed(2)).toBe('0.73');
});

const fields = [
  'id', 'market_and_exchange_names', 'report_date_as_yyyy_mm_dd', 'cftc_contract_market_code', 'open_interest_all',
  'dealer_positions_long_all', 'dealer_positions_short_all', 'dealer_positions_spread_all',
  'asset_mgr_positions_long', 'asset_mgr_positions_short', 'asset_mgr_positions_spread',
  'lev_money_positions_long', 'lev_money_positions_short', 'lev_money_positions_spread',
  'other_rept_positions_long', 'other_rept_positions_short', 'other_rept_positions_spread',
  'tot_rept_positions_long_all', 'tot_rept_positions_short', 'nonrept_positions_long_all', 'nonrept_positions_short_all',
  'futonly_or_combined'
];
const quote = (row: (string | number)[]) => row.map(cell => `"${cell}"`).join(',');
const header = quote(fields);
const syntheticRows = markets.map(([, code, market]) => quote([
  `220104${code}F`, `${market} - CHICAGO MERCANTILE EXCHANGE`, `${start}T00:00:00.000`, code,
  22, 1, 4, 2, 8, 2, 1, 4, 5, 0, 2, 3, 2, 20, 19, 2, 3, 'FutOnly'
]));
const original = [header, ...syntheticRows].join('\n');
const firstRow = syntheticRows[0];

test('the raw reader preserves reconciled gross positions for acquisition', () => {
  const reading = readCurrencyFutures(original);
  expect(reading.dates).toEqual([start]);
  for (const [currency, code] of markets) {
    expect(reading.at(currency, start)).toEqual({
      code, date: start, openInterest: 22,
      groups: [
        { key: 'dealer', long: 1, short: 4, spread: 2, net: -3 },
        { key: 'assetManager', long: 8, short: 2, spread: 1, net: 6 },
        { key: 'leveragedFunds', long: 4, short: 5, spread: 0, net: -1 },
        { key: 'otherReportables', long: 2, short: 3, spread: 2, net: -1 },
        { key: 'nonReportables', long: 2, short: 3, spread: 0, net: -1 }
      ]
    });
  }
});

test('zero open interest leaves a gap in shares and their changes, not in net contracts', () => {
  const zero = { ...published[markets.length], openInterest: 0, groups: groups([0, 0, 0, 0, 0]) };
  const sample = readFuturesProjection(synthetic(published.with(markets.length, zero)));
  const empty = sample.at('EUR', start)!;
  const later = sample.at('EUR', end)!;
  expect(netPositions(empty).rows).toEqual(keys.map(key => ({ key, start: { net: 0, share: null } })));
  expect(netPositions(later, empty).rows).toEqual(published[0].groups.map(({ key, net }) => ({
    key, start: { net: 0, share: null }, end: { net, share: net / 31 }, change: { net, percentagePoints: null }
  })));
});

test.each([
  ['an unexpected header', original.replace('"id"', '"unexpected"'), 'Unexpected TFF CSV header'],
  ['a malformed row', original.replace('"22"', '22'), 'Unexpected TFF CSV row'],
  ['a duplicate observation', original + '\n' + firstRow, 'Duplicate TFF observation: 220104099741F'],
  ['an incomplete cut', [header, ...syntheticRows.slice(1)].join('\n'), `Incomplete TFF report date: ${start}`],
  ['a combined report', original.replace('"FutOnly"', '"Combined"'), 'Unexpected TFF observation: 220104099741F'],
  ['an unexpected contract', original.replace('"099741"', '"991741"'), 'Unexpected TFF observation: 220104099741F'],
  ['a missing value', original.replace('"22"', '""'), 'Invalid TFF position: 220104099741F'],
  ['unreconciled open interest', original.replace('"22"', '"23"'), 'Unreconciled TFF positions: 220104099741F'],
  ['unreconciled group spreading', original.replace('"22","1","4","2"', '"22","1","4","3"'), 'Unreconciled TFF positions: 220104099741F']
])('the raw reader rejects %s without affecting the next valid read', (_reason, input, error) => {
  expect(() => readCurrencyFutures(input)).toThrow(new Error(error));
  const valid = readCurrencyFutures(original);
  expect(valid.at('EUR', start)?.openInterest).toBe(22);
  expect(valid.dates).toEqual([start]);
});
