import { beforeEach, describe, expect, it, vi } from 'vitest';
import { portfolioEdition, futuresEdition } from '../scripts/capital.ts';
import { treasuryEdition } from '../scripts/treasury.ts';
import { balancesEdition, ratesEdition } from '../scripts/eurosystem.ts';
import { creditEdition } from '../scripts/credit.ts';
import { marketKeys, refreshMarkets, type MarketEdition } from '../scripts/markets.ts';
import { creditQuarter, creditQuarterIndex, dollarCreditHeader, dollarCreditQuarters } from '../src/lib/dollarCreditData.ts';

vi.mock('../scripts/capital.ts', () => ({ portfolioEdition: vi.fn(), futuresEdition: vi.fn() }));
vi.mock('../scripts/treasury.ts', () => ({ treasuryEdition: vi.fn() }));
vi.mock('../scripts/eurosystem.ts', () => ({ balancesEdition: vi.fn(), ratesEdition: vi.fn() }));
vi.mock('../scripts/credit.ts', () => ({ creditEdition: vi.fn() }));

const keys = ['portfolio', 'futures', 'treasury', 'balances', 'rates', 'credit'] as const;
const sources = {
  portfolio: vi.mocked(portfolioEdition),
  futures: vi.mocked(futuresEdition),
  treasury: vi.mocked(treasuryEdition),
  balances: vi.mocked(balancesEdition),
  rates: vi.mocked(ratesEdition),
  credit: vi.mocked(creditEdition)
};

const older = '2026-01-02';
const current = '2027-01-04';
const newer = '2027-01-06';
const asOf = '2027-01-08';
const firstAccess = '2027-01-05';
const block = (through: string, data: unknown) => ({ through, data: JSON.stringify(data) });
const month = (value: string, amount = 1) => ({
  month: value, total: { assetsTenths: amount, liabilitiesTenths: 0 },
  equity: { assetsTenths: amount, liabilitiesTenths: 0 }, debt: { assetsTenths: 0, liabilitiesTenths: 0 }
});
const portfolio = (...months: string[]) => block(months.at(-1)!, months.map(value => month(value)));
const treasury = (...dates: string[]) => block(dates.at(-1)!, {
  curves: dates.map(date => ({ date, bp: [101] })), realCurves: dates.map(() => [null])
});
const balances = (...dates: string[]) => block(dates.at(-1)!, dates.map(date => ({
  date, currentAccounts: 1, reserveRequirements: 2, depositFacility: 3, marginalLendingFacility: 4, excessLiquidity: 5
})));
const rates = (dates: string[], opening = '2025-12-31') => block(dates.at(-1)!, {
  depositFacility: [[opening, '2.00']], estr: dates.map(date => [date, '1.900'])
});
const futures = (...dates: string[]) => block(dates.at(-1)!, dates.map(date => ({
  date, currency: 'EUR', openInterest: 1, groups: [{ key: 'dealer', net: 0 }]
})));
function credit(through: string) {
  const latest = creditQuarterIndex(through);
  const quarters = Array.from({ length: dollarCreditQuarters }, (_, i) =>
    `${creditQuarter(latest - dollarCreditQuarters + 1 + i)},1,2,3,4,5,6`);
  return { through, data: [dollarCreditHeader, ...quarters, ''].join('\n') };
}
function projections() {
  return {
    portfolio: portfolio('2025-12', '2026-11'),
    futures: futures('2026-12-22', '2026-12-29'),
    treasury: treasury(older, current),
    balances: balances(older, current),
    rates: rates([older, current]),
    credit: credit('2026-Q3')
  };
}

const withAccess = (projection: ReturnType<typeof block>, accessed = asOf) => ({ ...projection, accessed });

function initial(accessed = firstAccess): MarketEdition {
  const baseline = projections();
  return Object.fromEntries(keys.map(key => [key, withAccess(baseline[key], accessed)])) as MarketEdition;
}

const load = vi.fn(async (_url: string) => new Uint8Array());

beforeEach(() => {
  vi.resetAllMocks();
  const baseline = projections();
  for (const key of keys) sources[key].mockResolvedValue(baseline[key]);
});

describe('refreshMarkets', () => {
  it('acquires each projection once with the same loader and cutoff, in canonical edition order', async () => {
    const { edition, retained } = await refreshMarkets(load, asOf);
    expect(marketKeys).toEqual(keys);
    expect(Object.keys(edition)).toEqual(keys);
    expect(edition).toEqual(initial(asOf));
    expect(retained).toEqual([]);
    for (const key of keys) expect(sources[key].mock.calls).toEqual([[load, asOf]]);
    expect(load).not.toHaveBeenCalled();
  });

  it.each(['2027-02-29', '2027-1-08', '2027-01-08T00:00:00Z'])('rejects invalid cutoff %s before acquisition', async invalid => {
    await expect(refreshMarkets(load, invalid)).rejects.toThrow(/^Invalid market asOf date$/);
    for (const key of keys) expect(sources[key]).not.toHaveBeenCalled();
  });

  it('preserves first access dates and edition JSON for identical bytes on a later run', async () => {
    const { edition } = await refreshMarkets(load, firstAccess);
    expect(edition).toEqual(initial());
    const updated = await refreshMarkets(load, asOf, edition);
    expect(JSON.stringify(updated.edition)).toBe(JSON.stringify(edition));
    expect(updated.retained).toEqual([]);
  });

  it('aborts a first edition on acquisition error without leaking its details', async () => {
    sources.credit.mockRejectedValueOnce(Error('raw provider response'));
    await expect(refreshMarkets(load, asOf)).rejects.toThrow(/^Unavailable market block: credit$/);
  });

  it('aborts a first edition on a missing block', async () => {
    sources.treasury.mockResolvedValueOnce({ through: '', data: '' });
    await expect(refreshMarkets(load, asOf)).rejects.toThrow(/^Unavailable market block: treasury$/);
  });

  it('aborts a first edition when a rate session has no balance', async () => {
    sources.rates.mockResolvedValueOnce(rates([older, current, newer]));
    await expect(refreshMarkets(load, asOf)).rejects.toThrow(/^Incompatible market balances and rates$/);
  });

  it('preserves access dates on fallback but stamps a same-cutoff revision with its own access date', async () => {
    const previous = initial();
    const revised = block(previous.portfolio.through, [month('2025-12', 2), month('2026-11', 3)]);
    sources.portfolio.mockResolvedValueOnce(revised);
    sources.futures.mockResolvedValueOnce(futures('2026-12-15', '2026-12-22'));
    sources.treasury.mockRejectedValueOnce(Error('raw provider response'));
    sources.credit.mockRejectedValueOnce(Error('raw provider response'));

    await expect(refreshMarkets(load, asOf, previous)).resolves.toEqual({
      edition: { ...initial(), portfolio: withAccess(revised) }, retained: ['futures', 'treasury', 'credit']
    });
    expect(previous).toEqual(initial());
  });

  it.each([
    ['portfolio', portfolio('2026-11', '2026-12')],
    ['treasury', treasury(current, newer)],
    ['balances', balances(current, newer)],
    ['rates', rates([current, newer])]
  ] as const)('retains %s if the new projection drops an older observation despite advancing', async (key, candidate) => {
    const previous = initial();
    sources[key].mockResolvedValueOnce(candidate);
    if (key === 'rates') sources.balances.mockResolvedValueOnce(balances(older, current, newer));
    await expect(refreshMarkets(load, asOf, previous)).resolves.toEqual({
      edition: { ...previous, ...(key === 'rates' ? { balances: withAccess(balances(older, current, newer)) } : {}) },
      retained: [key]
    });
  });

  it('allows the TFF and BIS rolling windows to drop their oldest periods as they advance', async () => {
    const nextFutures = futures('2026-12-29', newer);
    const nextCredit = credit('2026-Q4');
    sources.futures.mockResolvedValueOnce(nextFutures);
    sources.credit.mockResolvedValueOnce(nextCredit);
    await expect(refreshMarkets(load, asOf, initial())).resolves.toEqual({
      edition: { ...initial(), futures: withAccess(nextFutures), credit: withAccess(nextCredit) }, retained: []
    });
  });

  it('retains balances when the new year has no observations without blocking Treasury', async () => {
    const previous = {
      ...initial('2026-12-31'),
      treasury: withAccess(treasury(older), '2026-12-31'),
      balances: withAccess(balances(older), '2026-12-31'),
      rates: withAccess(rates([older]), '2026-12-31')
    };
    const cutoff = '2027-01-05';
    const nextTreasury = treasury(older, current);
    sources.balances.mockResolvedValueOnce(balances(older));
    sources.rates.mockResolvedValueOnce(rates([older]));
    sources.treasury.mockResolvedValueOnce(nextTreasury);

    const { edition, retained } = await refreshMarkets(load, cutoff, previous);
    expect(retained).toContain('balances');
    expect(JSON.stringify(edition.balances)).toBe(JSON.stringify(previous.balances));
    expect(edition.balances.accessed).toBe('2026-12-31');
    expect(edition.treasury).toEqual(withAccess(nextTreasury, cutoff));
  });

  it('keeps newer balances when rates simply lag', async () => {
    const nextBalances = balances(older, current, newer);
    sources.balances.mockResolvedValueOnce(nextBalances);
    await expect(refreshMarkets(load, asOf, initial())).resolves.toEqual({
      edition: { ...initial(), balances: withAccess(nextBalances) }, retained: []
    });
  });

  it('reconciles incompatible new rates against prior rates before giving up newer balances', async () => {
    const nextBalances = balances(older, current, newer);
    sources.balances.mockResolvedValueOnce(nextBalances);
    sources.rates.mockResolvedValueOnce(rates([older, current, '2027-01-07']));
    await expect(refreshMarkets(load, asOf, initial())).resolves.toEqual({
      edition: { ...initial(), balances: withAccess(nextBalances) }, retained: ['rates']
    });
  });

  it('retains the verified pair if neither new nor previous rates join the new balances', async () => {
    const previous = {
      ...initial(), balances: withAccess(balances(current), firstAccess), rates: withAccess(rates([current], current), firstAccess)
    };
    sources.balances.mockResolvedValueOnce(balances(older, current, newer));
    sources.rates.mockResolvedValueOnce(rates([current, newer], current));
    await expect(refreshMarkets(load, asOf, previous)).resolves.toEqual({
      edition: previous, retained: ['balances', 'rates']
    });
  });
});
