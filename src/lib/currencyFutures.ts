import edition from './markets/futures.json';
import { readFuturesProjection } from './currencyFuturesData.ts';

export { contracts, futuresSource, netPositions, readCurrencyFutures, type FuturesCurrency } from './currencyFuturesData.ts';

export const futures = readFuturesProjection(edition);
