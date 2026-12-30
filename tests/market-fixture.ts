import type { MarketEdition } from '../scripts/markets.ts';
import { contracts } from '../src/lib/currencyFuturesData.ts';
import { dollarCreditHeader } from '../src/lib/dollarCreditData.ts';

// Synthetic archive inputs only. No downloaded responses or local snapshots.
export function marketFixture(): MarketEdition {
  const accessed = '2026-12-29';
  const block = (through: string, rows: unknown) => ({ through, data: JSON.stringify(rows), accessed });
  const directions = { assetsTenths: -10, liabilitiesTenths: 2 };
  const groups = ['dealer', 'assetManager', 'leveragedFunds', 'otherReportables', 'nonReportables']
    .map((key, i) => ({ key, net: i - 2 }));
  const dates = Array.from({ length: 10 }, (_, i) => `2026-12-${i + 10}`);
  const quarters = ['2024-Q3', '2024-Q4', '2025-Q1', '2025-Q2', '2025-Q3', '2025-Q4', '2026-Q1', '2026-Q2'];
  return {
    portfolio: block('2026-10', [{ month: '2026-10', total: directions, equity: directions, debt: directions }]),
    futures: block('2026-12-19', dates.flatMap(date => contracts.map(({ currency }) => ({
      date, currency, openInterest: 15, groups
    })))),
    treasury: block('2026-12-28', {
      curves: [{ date: '2026-12-28', bp: Array(14).fill(345) }],
      realCurves: [[...Array(9).fill(null), 89, 98, 104, 109, 121]]
    }),
    balances: block('2026-12-28', [{ date: '2026-12-28', currentAccounts: 1, reserveRequirements: 2,
      depositFacility: 4, marginalLendingFacility: 1, excessLiquidity: 3 }]),
    rates: block('2026-12-28', { depositFacility: [['2025-12-25', '-0.25']], estr: [['2026-12-28', '-0.301']] }),
    credit: { through: '2026-Q2', data: [dollarCreditHeader, ...quarters.map(q => q + ',100,3,51,2,50,-1'), ''].join('\n'), accessed }
  };
}
