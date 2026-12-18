import { strToU8, zipSync } from 'fflate';
import { currencies } from '../src/lib/fx.ts';

const codes = currencies.filter(c => c !== 'EUR');

export const quotes = (chf: string) => ['1.1', chf, '0.86', '160', '7', '1.45', '1.62', '1.75', '11', '12'];

export function dailyZip(date: string, chf = '1.0000', rates = codes.map(c => c === 'CHF' ? chf : '1.2')) {
  const day = new Date(date).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  return zipSync({ 'eurofxref.csv': strToU8(`Date, ${codes.join(', ')}, \n${day}, ${rates.join(', ')}, \n`) });
}

export function recentXml(dates: readonly string[], lastCHF = '1.0000', previousCHF = '1.0000') {
  const rows = dates.toReversed().map((date, i) => {
    const values = quotes(i === 0 ? lastCHF : i === 1 ? previousCHF : '1.0000');
    return `<Cube time="${date}">` + codes.map((code, j) =>
      `<Cube currency="${code}" rate="${values[j]}"/>`).join('') + '</Cube>';
  });
  return strToU8('<?xml version="1.0" encoding="UTF-8"?>' +
    '<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">' +
    '<gesmes:subject>Reference rates</gesmes:subject><gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>' +
    '<Cube>' + rows.join('') + '</Cube></gesmes:Envelope>');
}
