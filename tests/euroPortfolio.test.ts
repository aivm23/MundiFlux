import { expect, test, vi } from 'vitest';
import projection from '../src/lib/markets/portfolio.json';
import { euroPortfolioAccessed, euroPortfolioHistory, euroPortfolioMonths, euroPortfolioPeriod, portfolioInstruments } from '../src/lib/euroPortfolio.ts';
import { readEuroPortfolio } from '../src/lib/euroPortfolioData.ts';

type Observations = ReturnType<typeof readEuroPortfolio>['observations'];
const instruments = ['total', 'equity', 'debt'] as const;

async function loadProjection(observations: Observations, accessed = '2027-01-03') {
  vi.resetModules();
  vi.doMock('../src/lib/markets/portfolio.json', () => ({
    default: { through: observations.at(-1)?.month, accessed, data: JSON.stringify(observations) }
  }));
  try {
    return await import('../src/lib/euroPortfolio.ts');
  } finally {
    vi.doUnmock('../src/lib/markets/portfolio.json');
    vi.resetModules();
  }
}

test('a revised projected edition drives the reading and its access date', async () => {
  const portfolio = await loadProjection([{ month: '2026-09',
    total: { assetsTenths: -220, liabilitiesTenths: 49 },
    equity: { assetsTenths: -120, liabilitiesTenths: -31 },
    debt: { assetsTenths: -99, liabilitiesTenths: 80 }
  }]);
  expect(portfolio.euroPortfolioPeriod('2026-09', 'month')).toEqual({
    start: '2026-09', end: '2026-09',
    total: { assetsTenths: -220, liabilitiesTenths: 49, netTenths: -269 },
    equity: { assetsTenths: -120, liabilitiesTenths: -31, netTenths: -89 },
    debt: { assetsTenths: -99, liabilitiesTenths: 80, netTenths: -179 }
  });
  expect(portfolio.euroPortfolioMonths).toEqual(['2026-09']);
  expect(portfolio.euroPortfolioAccessed).toBe('2027-01-03');
});

function sourceFixture(time: Record<string, number>) {
  const axis = (index: Record<string, number>) => ({ category: { index } });
  const dimension = {
    freq: axis({ M: 0 }), currency: axis({ MIO_EUR: 0 }),
    bop_item: axis({ FA__P__F: 0, FA__P__F5: 1, FA__P__F3: 2 }), sector10: axis({ S1: 0 }),
    s_adj: axis({ NSA: 0 }), sectpart: axis({ S1: 0 }), stk_flow: axis({ ASS: 0, LIAB: 1 }),
    partner: axis({ EXT_EA21: 0 }), geo: axis({ EA21: 0 }), time: axis(time)
  };
  return { dimension, id: Object.keys(dimension), size: [1, 1, 3, 1, 1, 1, 2, 1, 1, 2],
    value: [1, 2, 0.3, -0.4, 1.5, 0.6, -0.7, 1.8, -0.9, 1.1, 1.2, -2.3]
      .reduce<Record<number, number>>((values, amount, i) => ({ ...values, [i]: amount }), {}) };
}

test.each([
  ['June reusing the July position', '2015-07', 1],
  ['a position below the time axis', '2015-06', -1],
  ['a position at the size of the time axis', '2015-06', 2],
  ['a fractional position', '2015-06', 0.5]
] as const)('rejects %s before projecting EA21 values', (_case, conflict, column) => {
  expect(() => readEuroPortfolio(sourceFixture({ '2015-06': column, '2015-07': 1 }))).toThrow(
    new Error(`Invalid EA21 portfolio time index for ${conflict}: ${column}`)
  );
});

test('EA21 orders months chronologically while reading their declared positions', () => {
  expect(readEuroPortfolio(sourceFixture({ '2015-07': 0, '2015-06': 1 }))).toEqual({
    latestMonth: '2015-07',
    observations: [
      { month: '2015-06', total: { assetsTenths: 20, liabilitiesTenths: -4 },
        equity: { assetsTenths: 6, liabilitiesTenths: 18 }, debt: { assetsTenths: 11, liabilitiesTenths: -23 } },
      { month: '2015-07', total: { assetsTenths: 10, liabilitiesTenths: 3 },
        equity: { assetsTenths: 15, liabilitiesTenths: -7 }, debt: { assetsTenths: -9, liabilitiesTenths: 12 } }
    ]
  });
});

const observations: Observations = JSON.parse(projection.data);
const sourceByMonth = new Map(observations.map(row => [row.month, row]));
function shift(month: string, by: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 7);
}

const directions = (assetsTenths: number, liabilitiesTenths: number) => ({ assetsTenths, liabilitiesTenths });
const flows = (assetsTenths: number, liabilitiesTenths: number) => ({
  ...directions(assetsTenths, liabilitiesTenths), netTenths: assetsTenths - liabilitiesTenths
});

function sourceWindow(end: string, length: number) {
  const months = Array.from({ length }, (_, i) => shift(end, i + 1 - length));
  const rows = months.map(month => sourceByMonth.get(month));
  if (!rows.every(row => row !== undefined)) return null;
  const sum = (item: typeof instruments[number]) => flows(
    rows.reduce((acc, row) => acc + row[item].assetsTenths, 0),
    rows.reduce((acc, row) => acc + row[item].liabilitiesTenths, 0)
  );
  return { start: months[0], end, total: sum('total'), equity: sum('equity'), debt: sum('debt') };
}

test('the projected edition exposes all observed months and their access date, not unobserved surrounds', () => {
  const months = [...sourceByMonth.keys()];
  expect(portfolioInstruments).toEqual(instruments);
  expect(euroPortfolioMonths).toEqual(months);
  expect(months.at(-1)).toBe(projection.through);
  expect(euroPortfolioAccessed).toBe(projection.accessed);
  for (const missing of [shift(months[0], -1), shift(projection.through, 1)]) {
    for (const period of ['month', 'year'] as const) {
      expect(euroPortfolioPeriod(missing, period)).toBeNull();
      expect(euroPortfolioHistory(missing, period)).toBeNull();
    }
  }
});

test.each([['month', 1], ['year', 12]] as const)(
  'matches the projected values for all %s intervals and prior-year differences', (period, length) => {
    const points = euroPortfolioHistory(projection.through, period)!.points;
    expect(points.map(point => point.end)).toEqual([...sourceByMonth.keys()]);
    for (const point of points) {
      const current = sourceWindow(point.end, length);
      const prior = sourceWindow(shift(point.end, -12), length);
      const expectedDifference = current && prior ? Object.fromEntries(instruments.map(item => [item, flows(
        current[item].assetsTenths - prior[item].assetsTenths,
        current[item].liabilitiesTenths - prior[item].liabilitiesTenths
      )])) : null;
      expect(euroPortfolioPeriod(point.end, period)).toEqual(current);
      expect(point.reading, `${period} ${point.end}`).toEqual(current);
      expect(point.priorYearDifference, `${period} ${point.end}`).toEqual(expectedDifference);
    }
  }
);

function withTotalNets(nets: readonly (number | null)[]) {
  return loadProjection(nets.flatMap((net, i) => net === null ? [] : [{
    month: shift('1999-04', i), total: directions(net, 0), equity: directions(0, 0), debt: directions(0, 0)
  }]));
}

test('keeps periods unavailable until the first exact month or trailing-year comparison', async () => {
  const { euroPortfolioHistory: history, euroPortfolioPeriod: period } = await withTotalNets(
    Array.from({ length: 24 }, (_, i) => i)
  );
  for (let i = 0; i < 11; i++) expect(period(shift('1999-04', i), 'year')).toBeNull();
  expect(period('2000-03', 'year')).toEqual({ start: '1999-04', end: '2000-03',
    total: flows(66, 0), equity: flows(0, 0), debt: flows(0, 0) });
  expect(period('2000-04', 'year')).toEqual({ start: '1999-05', end: '2000-04',
    total: flows(78, 0), equity: flows(0, 0), debt: flows(0, 0) });
  expect(history('2000-03', 'month')?.points.at(-1)?.priorYearDifference).toBeNull();
  expect(history('2000-04', 'month')?.points.at(-1)?.priorYearDifference).toEqual({
    total: flows(12, 0), equity: flows(0, 0), debt: flows(0, 0)
  });
  expect(history('2001-02', 'year')?.points.at(-1)?.priorYearDifference).toBeNull();
  expect(history('2001-03', 'year')?.points.at(-1)?.priorYearDifference).toEqual({
    total: flows(144, 0), equity: flows(0, 0), debt: flows(0, 0)
  });
});

test('a missing calendar month cannot be replaced by an earlier position for readings or comparisons', async () => {
  const { euroPortfolioHistory: history, euroPortfolioPeriod: period } = await withTotalNets(
    Array.from({ length: 38 }, (_, i) => i === 12 ? null : i)
  );
  expect(history('2000-04', 'month')).toBeNull();
  expect(period('2000-04', 'month')).toBeNull();
  expect(history('2001-04', 'month')?.points.at(-1)).toMatchObject({
    end: '2001-04', reading: { start: '2001-04', total: flows(24, 0) }, priorYearDifference: null
  });
  expect(history('2001-03', 'year')?.points.at(-1)).toEqual({
    end: '2001-03', reading: null, priorYearDifference: null, turn: null
  });
  expect(history('2001-05', 'year')?.points.at(-1)).toMatchObject({
    end: '2001-05', reading: { start: '2000-06', total: flows(234, 0) }, priorYearDifference: null
  });
  expect(history('2002-04', 'year')?.points.at(-1)?.priorYearDifference).toEqual({
    total: flows(144, 0), equity: flows(0, 0), debt: flows(0, 0)
  });
});

test('monthly turns appear at confirmation, skipping neither flat changes nor missing months', async () => {
  const { euroPortfolioHistory: history } = await withTotalNets([10, 30, 20, 20, -5, 40, null, 1, 90, 10]);
  const peak = { month: '1999-05', confirmedAt: '1999-06', kind: 'peak' };
  const trough = { month: '1999-08', confirmedAt: '1999-09', kind: 'trough' };
  const nextPeak = { month: '1999-12', confirmedAt: '2000-01', kind: 'peak' };
  const cases = [
    ['1999-05', null, null], ['1999-06', peak, peak], ['1999-07', null, peak],
    ['1999-08', null, peak], ['1999-09', trough, trough], ['1999-11', null, trough],
    ['1999-12', null, trough], ['2000-01', nextPeak, nextPeak]
  ] as const;
  for (const [end, turn, latestTurn] of cases) {
    const result = history(end, 'month');
    expect(result?.points.at(-1)).toMatchObject({ end, turn });
    expect(result?.latestTurn).toEqual(latestTurn);
  }
});

test('the rolling-year turn needs three complete windows and never appears before the third close', async () => {
  const { euroPortfolioHistory: history } = await withTotalNets([...Array(12).fill(0), 1, -2]);
  const peak = { month: '2000-04', confirmedAt: '2000-05', kind: 'peak' };
  expect(history('2000-04', 'year')?.latestTurn).toBeNull();
  const result = history('2000-05', 'year');
  expect(result?.points.slice(-4).map(point => [point.end, point.reading?.total.netTenths ?? null, point.turn])).toEqual([
    ['2000-02', null, null], ['2000-03', 0, null], ['2000-04', 1, null], ['2000-05', -1, peak]
  ]);
  expect(result?.latestTurn).toEqual(peak);
});
