import { contracts, futuresFields, readCurrencyFutures } from '../src/lib/currencyFuturesData.ts';
import { readEuroPortfolio } from '../src/lib/euroPortfolioData.ts';

const portfolioUrl = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/bop_eu6_m?geo=EA21&partner=EXT_EA21&bop_item=FA__P__F&bop_item=FA__P__F5&bop_item=FA__P__F3&stk_flow=ASS&stk_flow=LIAB&sector10=S1&sectpart=S1&s_adj=NSA&currency=MIO_EUR';
export const reportCount = 10;
const futuresQuery = new URLSearchParams({
  $select: futuresFields.join(','),
  $where: `cftc_contract_market_code in (${contracts.map(({ code }) => `'${code}'`).join(',')}) AND futonly_or_combined = 'FutOnly'`,
  $order: 'report_date_as_yyyy_mm_dd DESC,cftc_contract_market_code ASC',
  $limit: String(reportCount * contracts.length)
});
const futuresUrl = `https://publicreporting.cftc.gov/resource/gpe5-46if.csv?${futuresQuery}`;
const decoder = new TextDecoder('utf-8', { fatal: true });

type Load = (url: string) => Promise<Uint8Array>;

function validateCutoff(asOf: string) {
  const date = new Date(`${asOf}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== asOf) {
    throw new Error('Invalid Capital cutoff date');
  }
}

export async function portfolioEdition(load: Load, asOf: string) {
  validateCutoff(asOf);
  const input = decoder.decode(await load(portfolioUrl));
  let snapshot: unknown;
  try {
    snapshot = JSON.parse(input);
  } catch {
    throw new Error('Invalid EA21 portfolio JSON');
  }
  const { observations, latestMonth: through } = readEuroPortfolio(snapshot);
  if (through && through > asOf.slice(0, 7)) throw new Error('Future EA21 portfolio month');
  if (!through || observations.at(-1)?.month !== through) throw new Error('Incomplete EA21 portfolio latest month');
  return { through, data: JSON.stringify(observations) };
}

export async function futuresEdition(load: Load, asOf: string) {
  validateCutoff(asOf);
  // Limit ordered source rows, not calendar dates; the reader rejects an incomplete cut at either boundary.
  const reports = readCurrencyFutures(decoder.decode(await load(futuresUrl)));
  const through = reports.dates.at(-1)!;
  if (through > asOf) throw new Error('Future TFF report date');
  if (reports.dates.length !== reportCount) throw new Error(`Expected ${reportCount} TFF report dates`);
  const data = JSON.stringify(reports.dates.flatMap(date => contracts.map(({ currency }) => {
    const { openInterest, groups } = reports.at(currency, date)!;
    return { date, currency, openInterest, groups: groups.map(({ key, net }) => ({ key, net })) };
  })));
  return { through, data };
}
