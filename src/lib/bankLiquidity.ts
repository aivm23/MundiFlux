import type { readBalances } from './eurosystemData.ts';
import projection from './markets/balances.json';

export const bankLiquiditySource = 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/minimum_reserves/html/index.en.html';
export const bankLiquidityAccessed = projection.accessed;
export const bankLiquidity: ReturnType<typeof readBalances> = JSON.parse(projection.data);

export function excessFromComponents(row: (typeof bankLiquidity)[number]) {
  return row.currentAccounts - row.reserveRequirements + row.depositFacility - row.marginalLendingFacility;
}
