import portfolio from './markets/portfolio.json';
import type { readEuroPortfolio } from './euroPortfolioData.ts';

// ECB via Eurostat, bop_eu6_m: M, MIO_EUR, EA21 vs EXT_EA21, S1 for both sectors, NSA.
export const euroPortfolioSource = 'https://ec.europa.eu/eurostat/databrowser/view/bop_eu6_m/default/table?lang=en';
export const euroPortfolioAccessed = portfolio.accessed;
export const portfolioInstruments = ['total', 'equity', 'debt'] as const;

const observations: ReturnType<typeof readEuroPortfolio>['observations'] = JSON.parse(portfolio.data);

export const euroPortfolioMonths = observations.map(row => row.month);
export type PortfolioPeriod = 'month' | 'year';
export const monthNumber = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5));

export function euroPortfolioPeriod(end: string, period: PortfolioPeriod) {
  const index = euroPortfolioMonths.indexOf(end);
  const offset = period === 'year' ? 11 : 0;
  const start = euroPortfolioMonths[index - offset];
  if (!start || monthNumber(end) - monthNumber(start) !== offset) return null;
  const window = observations.slice(index - offset, index + 1);
  const sum = (item: typeof portfolioInstruments[number]) => {
    let assetsTenths = 0;
    let liabilitiesTenths = 0;
    for (const row of window) {
      assetsTenths += row[item].assetsTenths;
      liabilitiesTenths += row[item].liabilitiesTenths;
    }
    return { assetsTenths, liabilitiesTenths, netTenths: assetsTenths - liabilitiesTenths };
  };
  // Sum each reported series independently; rounded components need not add to the total.
  return { start, end, total: sum('total'), equity: sum('equity'), debt: sum('debt') };
}

type PortfolioReading = NonNullable<ReturnType<typeof euroPortfolioPeriod>>;
type PortfolioFlows = PortfolioReading['total'];
type PortfolioTurn = { month: string; confirmedAt: string; kind: 'peak' | 'trough' };
type PortfolioHistoryPoint = {
  end: string;
  reading: PortfolioReading | null;
  priorYearDifference: Record<typeof portfolioInstruments[number], PortfolioFlows> | null;
  turn: PortfolioTurn | null;
};

function difference(current: PortfolioFlows, prior: PortfolioFlows): PortfolioFlows {
  return {
    assetsTenths: current.assetsTenths - prior.assetsTenths,
    liabilitiesTenths: current.liabilitiesTenths - prior.liabilitiesTenths,
    netTenths: current.netTenths - prior.netTenths
  };
}

export function euroPortfolioHistory(end: string, period: PortfolioPeriod) {
  const last = euroPortfolioMonths.indexOf(end);
  if (last === -1) return null;

  const points: PortfolioHistoryPoint[] = [];
  let latestTurn: PortfolioTurn | null = null;
  for (const month of euroPortfolioMonths.slice(0, last + 1)) {
    const reading = euroPortfolioPeriod(month, period);
    const priorYear = `${String(Number(month.slice(0, 4)) - 1).padStart(4, '0')}${month.slice(4)}`;
    const prior = points.find(point => point.end === priorYear)?.reading;
    const priorYearDifference = reading && prior ? {
      total: difference(reading.total, prior.total),
      equity: difference(reading.equity, prior.equity),
      debt: difference(reading.debt, prior.debt)
    } : null;

    // The third close confirms a reversal in total net flows at the middle close.
    const earlier = points.at(-2)?.reading;
    const previous = points.at(-1)?.reading;
    let turn: PortfolioTurn | null = null;
    if (earlier && previous && reading && monthNumber(previous.end) - monthNumber(earlier.end) === 1 &&
        monthNumber(month) - monthNumber(previous.end) === 1) {
      const before = previous.total.netTenths - earlier.total.netTenths;
      const after = reading.total.netTenths - previous.total.netTenths;
      if ((before > 0 && after < 0) || (before < 0 && after > 0)) {
        turn = { month: previous.end, confirmedAt: month, kind: before > 0 ? 'peak' : 'trough' };
        latestTurn = turn;
      }
    }
    points.push({ end: month, reading, priorYearDifference, turn });
  }
  return { points, latestTurn };
}
