import { spawnSync } from 'node:child_process';
import { expect, test, vi } from 'vitest';
import { futuresEdition, portfolioEdition } from '../scripts/capital.ts';

const asOf = '2026-12-29';
const encode = (body: string) => new TextEncoder().encode(body);

const observations = Array.from({ length: 15 }, (_, i) => ({
  month: i < 5 ? `2025-${String(i + 8).padStart(2, '0')}` : `2026-${String(i - 4).padStart(2, '0')}`,
  total: { assetsTenths: 301 + i, liabilitiesTenths: -206 - i },
  equity: { assetsTenths: -180 - i, liabilitiesTenths: 311 + i },
  debt: { assetsTenths: 481 + i, liabilitiesTenths: -601 - i }
}));

function portfolio(permuted = false) {
  const months = ['2025-07', ...observations.map(row => row.month)];
  if (permuted) months.reverse();
  const axis = (codes: string[]) => ({ category: { index: Object.fromEntries(codes.map((code, i) => [code, i])) } });
  const items = ['FA__P__F', 'FA__P__F5', 'FA__P__F3'];
  const flows = ['ASS', 'LIAB'];
  if (permuted) {
    items.reverse();
    flows.reverse();
  }
  const dimension = {
    freq: axis(['M']), currency: axis(['MIO_EUR']), bop_item: axis(items), sector10: axis(['S1']),
    s_adj: axis(['NSA']), sectpart: axis(['S1']), stk_flow: axis(flows), partner: axis(['EXT_EA21']),
    geo: axis(['EA21']), time: axis(months)
  };
  const value: Record<number, number> = {};
  for (const row of observations) {
    const index = months.indexOf(row.month);
    for (const [key, item] of [['total', 'FA__P__F'], ['equity', 'FA__P__F5'], ['debt', 'FA__P__F3']] as const) {
      const base = items.indexOf(item) * 2;
      value[(base + flows.indexOf('ASS')) * months.length + index] = row[key].assetsTenths / 10;
      value[(base + flows.indexOf('LIAB')) * months.length + index] = row[key].liabilitiesTenths / 10;
    }
  }
  return { id: Object.keys(dimension), size: [1, 1, 3, 1, 1, 1, 2, 1, 1, months.length], dimension, value,
    updated: permuted ? 'second capture' : 'first capture', extension: { diagnostic: 'not public' } };
}

test('queries exactly the documented EA21 series and publishes only the monthly observations in time order', async () => {
  const load = vi.fn(async (_url: string) => encode(JSON.stringify(portfolio())));
  const edition = await portfolioEdition(load, asOf);
  expect(load.mock.calls).toEqual([[
    'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/bop_eu6_m?geo=EA21&partner=EXT_EA21&bop_item=FA__P__F&bop_item=FA__P__F5&bop_item=FA__P__F3&stk_flow=ASS&stk_flow=LIAB&sector10=S1&sectpart=S1&s_adj=NSA&currency=MIO_EUR'
  ]]);
  expect(edition).toEqual({ through: '2026-10', data: JSON.stringify(observations) });
  expect(await portfolioEdition(async () => encode(JSON.stringify(portfolio(true))), asOf)).toEqual(edition);
});

test.each([
  ['wrong geography', source => { source.dimension.geo.category.index = { EA20: 0 }; }, 'dimensions'],
  ['aliased instruments', source => { source.dimension.bop_item.category.index.FA__P__F3 = 0; }, 'dimensions'],
  ['invalid month', source => { source.dimension.time.category.index = { ...source.dimension.time.category.index,
    '2026-13': source.dimension.time.category.index['2026-10'] }; delete source.dimension.time.category.index['2026-10']; }, 'time index'],
  ['invalid precision', source => { source.value[1] = 1.23; }, 'Invalid EA21 portfolio value'],
  ['missing direction', source => { delete source.value[15]; }, 'Incomplete EA21 portfolio directions'],
  ['missing breakdown', source => { delete source.value[15]; delete source.value[31]; }, 'Incomplete EA21 portfolio breakdown'],
  ['missing latest month', source => { for (let i = 15; i < 96; i += 16) delete source.value[i]; }, 'Incomplete EA21 portfolio latest month'],
  ['future month', source => { source.dimension.time.category.index['2027-01'] = 15;
    delete source.dimension.time.category.index['2026-10']; }, 'Future EA21 portfolio month']
] satisfies [string, (source: ReturnType<typeof portfolio>) => void, string][])(
  'rejects an EA21 snapshot with %s rather than emitting an edition', async (_reason, mutate, message) => {
    const source = portfolio();
    mutate(source);
    await expect(portfolioEdition(async () => encode(JSON.stringify(source)), asOf)).rejects.toThrow(message);
  }
);

const codes = ['099741', '096742', '092741', '097741', '232741', '112741', '090741'];
const currencies = ['EUR', 'GBP', 'CHF', 'JPY', 'AUD', 'NZD', 'CAD'];
const markets = ['EURO FX', 'BRITISH POUND', 'SWISS FRANC', 'JAPANESE YEN', 'AUSTRALIAN DOLLAR', 'NZ DOLLAR', 'CANADIAN DOLLAR'];
const dates = ['2026-10-25', '2026-11-01', '2026-11-07', '2026-11-14', '2026-11-21', '2026-11-29',
  '2026-12-04', '2026-12-10', '2026-12-18', '2026-12-29'];
const fields = [
  'id', 'market_and_exchange_names', 'report_date_as_yyyy_mm_dd', 'cftc_contract_market_code', 'open_interest_all',
  'dealer_positions_long_all', 'dealer_positions_short_all', 'dealer_positions_spread_all',
  'asset_mgr_positions_long', 'asset_mgr_positions_short', 'asset_mgr_positions_spread',
  'lev_money_positions_long', 'lev_money_positions_short', 'lev_money_positions_spread',
  'other_rept_positions_long', 'other_rept_positions_short', 'other_rept_positions_spread',
  'tot_rept_positions_long_all', 'tot_rept_positions_short',
  'nonrept_positions_long_all', 'nonrept_positions_short_all', 'futonly_or_combined'
];
const report = (date: string, currency: number, offset: number) => [
  `${date.slice(2).replaceAll('-', '')}${codes[currency]}F`, `${markets[currency]} - CHICAGO MERCANTILE EXCHANGE`,
  `${date}T00:00:00.000`, codes[currency], 22 + offset, 1, 4, 2, 8, 2, 1, 4, 5, 0, 2, 3, 2, 20, 19,
  2 + offset, 3 + offset, 'FutOnly'
];
const reports = () => dates.flatMap((date, i) => codes.map((_, j) => report(date, j, i + j)));
const csv = (rows: (string | number)[][]) => encode([fields, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n'));

test('queries a fixed, bounded futures-only window and emits only ten actual cuts of signed nets and open interest', async () => {
  const load = vi.fn(async (_url: string) => csv(reports().reverse()));
  const edition = await futuresEdition(load, asOf);
  expect(load).toHaveBeenCalledTimes(1);
  const url = new URL(String(load.mock.calls[0][0]));
  expect(url.origin + url.pathname).toBe('https://publicreporting.cftc.gov/resource/gpe5-46if.csv');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    $select: fields.join(','),
    $where: `cftc_contract_market_code in (${codes.map(code => `'${code}'`).join(',')}) AND futonly_or_combined = 'FutOnly'`,
    $order: 'report_date_as_yyyy_mm_dd DESC,cftc_contract_market_code ASC', $limit: '70'
  });
  const groups = [{ key: 'dealer', net: -3 }, { key: 'assetManager', net: 6 }, { key: 'leveragedFunds', net: -1 },
    { key: 'otherReportables', net: -1 }, { key: 'nonReportables', net: -1 }];
  const data = JSON.stringify(dates.flatMap((date, i) => currencies.map((currency, j) => ({
    date, currency, openInterest: 22 + i + j, groups
  }))));
  expect(edition).toEqual({ through: asOf, data });
  expect(await futuresEdition(async () => csv(reports()), asOf)).toEqual(edition);
});

test.each([
  ['an incomplete last cut', () => reports().slice(0, -1), 'Incomplete TFF report date'],
  ['only nine full cuts', () => reports().slice(7), 'Expected 10 TFF report dates'],
  ['eleven full cuts', () => [...reports(), ...codes.map((_, i) => report('2026-10-18', i, 0))], 'Expected 10 TFF report dates'],
  ['a duplicate currency on the last cut', () => [...reports().slice(0, -1), reports()[68]], 'Duplicate TFF observation'],
  ['a future cut', () => [...reports().slice(0, -7), ...codes.map((_, i) => report('2026-12-30', i, 0))], 'Future TFF report date'],
  ['an invalid date', () => [...reports().slice(0, -7), report('2026-11-31', 0, 0)], 'Unexpected TFF observation'],
  ['unreconciled interest', () => reports().map((row, i) => i === 69 ? row.with(4, 9) : row), 'Unreconciled TFF positions']
] as const)('rejects CFTC data with %s rather than emitting an edition', async (_reason, makeRows, message) => {
  await expect(futuresEdition(async () => csv(makeRows()), asOf)).rejects.toThrow(message);
});

test('both adapters reject an invalid ISO cutoff before making any request', async () => {
  const load = vi.fn();
  for (const edition of [portfolioEdition, futuresEdition]) {
    await expect(edition(load, '2026-02-30')).rejects.toThrow('Invalid Capital cutoff date');
  }
  expect(load).not.toHaveBeenCalled();
});

test('a clean Node runner can import both adapters without a Vite loader', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { portfolioEdition, futuresEdition } from ${JSON.stringify(new URL('../scripts/capital.ts', import.meta.url).href)};
    if (typeof portfolioEdition !== 'function' || typeof futuresEdition !== 'function') process.exit(1);
  `], { encoding: 'utf8', env: {} });
  expect(result.status, result.stderr).toBe(0);
  expect([result.stdout, result.stderr]).toEqual(['', '']);
});
