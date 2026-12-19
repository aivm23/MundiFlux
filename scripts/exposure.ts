import type { liquidation } from '../src/lib/investment.ts';

type Position = { weight: number; sale: ReturnType<typeof liquidation> };

// Initial weights in the investor's currency, including cash. No flows or rebalancing.
export function portfolioImpact(positions: readonly Position[]) {
  let sum = 0, asset = 0, currency = 0;
  for (const { weight, sale } of positions) {
    if (!sale || !(weight >= 0 && weight <= 1)) return null;
    sum += weight;
    asset += weight * (sale.assetGain / sale.cost);
    currency += weight * (sale.currencyEffect / sale.cost);
  }
  if (Math.abs(sum - 1) > positions.length * Number.EPSILON) return null;
  return { asset, currency, total: asset + currency };
}
