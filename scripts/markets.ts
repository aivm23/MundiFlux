import { isReferenceDate, joinEuroRates, type RateSnapshot } from '../src/lib/eurosystemData.ts';
import type { TreasuryData } from '../src/lib/treasuryData.ts';
import { portfolioEdition, futuresEdition } from './capital.ts';
import { creditEdition } from './credit.ts';
import { balancesEdition, ratesEdition } from './eurosystem.ts';
import { treasuryEdition } from './treasury.ts';

export const marketKeys = ['portfolio', 'futures', 'treasury', 'balances', 'rates', 'credit'] as const;

type MarketKey = (typeof marketKeys)[number];
type MarketBlock = { through: string; data: string; accessed: string };

export type MarketEdition = Record<MarketKey, MarketBlock>;

const acquire = {
  portfolio: portfolioEdition,
  futures: futuresEdition,
  treasury: treasuryEdition,
  balances: balancesEdition,
  rates: ratesEdition,
  credit: creditEdition
};

type BalanceDates = { date: string }[];

function cumulativePeriods(key: MarketKey, data: string): string[] | undefined {
  switch (key) {
    case 'portfolio': return (JSON.parse(data) as { month: string }[]).map(({ month }) => month);
    case 'treasury': return (JSON.parse(data) as TreasuryData).curves.map(({ date }) => date);
    case 'balances': return (JSON.parse(data) as BalanceDates).map(({ date }) => date);
    // DFR changes encode effective intervals, not individual daily observations.
    case 'rates': return (JSON.parse(data) as RateSnapshot).estr.map(([date]) => date);
    // TFF and BIS intentionally replace rolling windows.
    case 'futures':
    case 'credit': return undefined;
  }
}

function compatible(balances: MarketBlock, rates: MarketBlock) {
  try {
    joinEuroRates(JSON.parse(balances.data) as BalanceDates, JSON.parse(rates.data) as RateSnapshot, rates.through);
    return true;
  } catch {
    return false;
  }
}

export async function refreshMarkets(
  load: (url: string) => Promise<Uint8Array>, asOf: string, previous?: MarketEdition
): Promise<{ edition: MarketEdition; retained: MarketKey[] }> {
  if (!isReferenceDate(asOf)) throw Error('Invalid market asOf date');

  const candidates = await Promise.allSettled(marketKeys.map(async key => {
    const block = await acquire[key](load, asOf);
    if (!block?.through || !block.data) return;
    const { through, data } = block;
    const prior = previous?.[key];
    if (prior && through < prior.through) return;
    // An empty annual ECB feed can leave a valid projection with only older years.
    if (prior && key === 'balances' && through.slice(0, 4) < asOf.slice(0, 4)) return;
    if (prior?.through === through && prior.data === data) return prior;

    const periods = cumulativePeriods(key, data);
    if (periods) {
      if (periods.at(-1) !== through) return;
      if (prior) {
        const available = new Set(periods);
        if (cumulativePeriods(key, prior.data)?.some(period => !available.has(period))) return;
      }
    }
    return { through, data, accessed: asOf };
  }));

  const retained = new Set<MarketKey>();
  const edition = Object.fromEntries(marketKeys.map((key, index) => {
    const candidate = candidates[index];
    if (candidate.status === 'fulfilled' && candidate.value) return [key, candidate.value];
    const prior = previous?.[key];
    if (!prior) throw Error(`Unavailable market block: ${key}`);
    retained.add(key);
    return [key, prior];
  })) as MarketEdition;

  // A rate cut can lag balances. Try the old rates before discarding any newer balances.
  if (!compatible(edition.balances, edition.rates)) {
    if (previous && edition.rates !== previous.rates && compatible(edition.balances, previous.rates)) {
      edition.rates = previous.rates;
      retained.add('rates');
    } else if (previous && compatible(previous.balances, previous.rates)) {
      edition.balances = previous.balances;
      edition.rates = previous.rates;
      retained.add('balances');
      retained.add('rates');
    } else {
      throw Error('Incompatible market balances and rates');
    }
  }

  return { edition, retained: marketKeys.filter(key => retained.has(key)) };
}
