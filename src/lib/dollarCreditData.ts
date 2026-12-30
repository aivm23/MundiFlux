export const dollarCreditFields = ['A.I.B', 'B.I.G', 'A.I.D'].flatMap(series =>
  [`Q.USD.3P.N.${series}.USD`, `Q.USD.3P.N.${series}.771`]);
export const dollarCreditHeader = ['TIME_PERIOD', ...dollarCreditFields].join(',');
export const dollarCreditQuarters = 8;

export function creditQuarterIndex(quarter: string) {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarter);
  if (!match) throw Error(`Invalid BIS GLI quarter: ${quarter}`);
  return Number(match[1]) * 4 + Number(match[2]) - 1;
}

export function creditQuarter(index: number) {
  return `${String(Math.floor(index / 4)).padStart(4, '0')}-Q${index % 4 + 1}`;
}

function parseValue(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d{1,3}))?$/.exec(value);
  if (!match) return NaN;
  const [, sign, whole, fraction = ''] = match;
  const thousandths = Number(sign + whole + fraction.padEnd(3, '0'));
  return Number.isSafeInteger(thousandths) ? thousandths / 1000 : NaN;
}

export function parseDollarCredit(source: string, through: string) {
  const [header, ...rows] = source.replace(/\r?\n$/, '').split(/\r?\n/);
  if (header !== dollarCreditHeader) throw Error('Unexpected BIS GLI columns');
  if (rows.length !== dollarCreditQuarters) throw Error('Expected eight BIS GLI quarters');
  const first = creditQuarterIndex(through) - dollarCreditQuarters + 1;

  return rows.map((row, index) => {
    const [quarter, ...cells] = row.split(',');
    if (quarter !== creditQuarter(first + index)) throw Error(`Invalid BIS GLI quarter: ${quarter}`);
    const values = cells.map(parseValue);
    if (values.length !== dollarCreditFields.length || values.some(value => !Number.isFinite(value))) {
      throw Error(`Invalid BIS GLI values for ${quarter}`);
    }
    const [totalUsd, totalRate, loansUsd, loansRate, debtUsd, debtRate] = values;
    return {
      quarter,
      total: { usdMillions: totalUsd, adjustedYearOnYear: totalRate },
      bankLoans: { usdMillions: loansUsd, adjustedYearOnYear: loansRate },
      debtSecurities: { usdMillions: debtUsd, adjustedYearOnYear: debtRate }
    };
  });
}
