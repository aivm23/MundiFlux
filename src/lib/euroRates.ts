import { bankLiquidity } from './bankLiquidity.ts';
import { joinEuroRates, type RateSnapshot } from './eurosystemData.ts';
import projection from './markets/rates.json';

export const euroRatesThrough = projection.through;
export const euroRatesAccessed = projection.accessed;

const snapshot: RateSnapshot = JSON.parse(projection.data);
const observations = joinEuroRates(bankLiquidity, snapshot, euroRatesThrough);

export function ratesForSession(date: string) {
  return observations.get(date);
}
