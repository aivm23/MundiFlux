import { strToU8, zipSync } from 'fflate';

export function syntheticZip(dates: readonly string[], lastCHF = '1.0000') {
  const header = 'Date,USD,CHF,GBP,JPY,CNY,CAD,AUD,NZD,SEK,NOK,';
  const rows = dates.toReversed().map((date, i) =>
    `${date},1.10,${i === 0 ? lastCHF : '1.0000'},0.86,160,7,1.45,1.62,1.75,11,12,`);
  return zipSync({ 'eurofxref-hist.csv': strToU8([header, ...rows].join('\r\n')) }, { level: 0 });
}
