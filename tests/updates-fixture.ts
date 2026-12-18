import { strToU8, zipSync } from 'fflate';
import { currencies } from '../src/lib/fx.ts';

const codes = currencies.filter(c => c !== 'EUR');

export function dailyZip(date: string, chf = '1.0000') {
  const day = new Date(date).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  const rates = codes.map(c => c === 'CHF' ? chf : '1.2');
  return zipSync({ 'eurofxref.csv': strToU8(`Date, ${codes.join(', ')}, \n${day}, ${rates.join(', ')}, \n`) });
}

export function recentXml(dates: readonly string[], lastCHF = '1.0000') {
  const rows = dates.toReversed().map((date, i) => {
    const values = ['1.1', i === 0 ? lastCHF : '1.0000', '0.86', '160', '7', '1.45', '1.62', '1.75', '11', '12'];
    return `<Cube time="${date}">` + codes.map((code, j) =>
      `<Cube currency="${code}" rate="${values[j]}"/>`).join('') + '</Cube>';
  });
  return strToU8('<?xml version="1.0" encoding="UTF-8"?>' +
    '<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">' +
    '<gesmes:subject>Reference rates</gesmes:subject><gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>' +
    '<Cube>' + rows.join('') + '</Cube></gesmes:Envelope>');
}
