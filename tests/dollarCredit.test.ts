import { describe, expect, it } from 'vitest';
import { dollarCredit } from '../src/lib/dollarCredit.ts';
import { parseDollarCredit as decodeDollarCredit } from '../src/lib/dollarCreditData.ts';
import projection from '../src/lib/markets/credit.json';

const header = 'TIME_PERIOD,Q.USD.3P.N.A.I.B.USD,Q.USD.3P.N.A.I.B.771,Q.USD.3P.N.B.I.G.USD,Q.USD.3P.N.B.I.G.771,Q.USD.3P.N.A.I.D.USD,Q.USD.3P.N.A.I.D.771';
const periods = ['2024-Q3', '2024-Q4', '2025-Q1', '2025-Q2', '2025-Q3', '2025-Q4', '2026-Q1', '2026-Q2'];
const rows = periods.map((quarter, i) => `${quarter},${100 + i}.001,-1.200,${40 + i}.00,4,60.000,9.123`);
const csv = [header, ...rows].join('\n');
const withFirstRow = (row: string) => [header, row, ...rows.slice(1)].join('\n');
const decode = (source: string) => decodeDollarCredit(source, '2026-Q2');

describe('BIS GLI E2.1 USD projection', () => {
  it('preserves the eight observed quarters and all 48 figures from the current projection in CSV order', () => {
    const expected = projection.data.trimEnd().split('\n').slice(1).map(line => {
      const [quarter, ...cells] = line.split(',');
      return [quarter, ...cells.map(Number)];
    });
    expect(dollarCredit).toHaveLength(8);
    expect(dollarCredit.at(-1)?.quarter).toBe(projection.through);
    expect(dollarCredit.map(({ quarter, total, bankLoans, debtSecurities }) => [
      quarter, ...[total, bankLoans, debtSecurities].flatMap(({ usdMillions, adjustedYearOnYear }) =>
        [usdMillions, adjustedYearOnYear])
    ])).toEqual(expected);
  });

  it('keeps independent published rates and balances even when the components do not add up', () => {
    expect(decode(csv)).toEqual(periods.map((quarter, i) => ({
      quarter,
      total: { usdMillions: 100.001 + i, adjustedYearOnYear: -1.2 },
      bankLoans: { usdMillions: 40 + i, adjustedYearOnYear: 4 },
      debtSecurities: { usdMillions: 60, adjustedYearOnYear: 9.123 }
    })));
  });

  it('rejects unexpected BIS series keys and column order', () => {
    expect(() => decode(csv.replace('3P.N', '3P.A'))).toThrow('Unexpected BIS GLI columns');
    const [date, balance, rate, ...rest] = header.split(',');
    expect(() => decode([[date, rate, balance, ...rest].join(','), ...rows].join('\n')))
      .toThrow('Unexpected BIS GLI columns');
  });

  it('rejects missing, duplicate, out-of-order and malformed quarters', () => {
    expect(() => decode([header, ...rows.slice(1)].join('\n')))
      .toThrow('Expected eight BIS GLI quarters');
    expect(() => decode(withFirstRow(rows[0].replace('Q3', 'Q4'))))
      .toThrow('Invalid BIS GLI quarter: 2024-Q4');
    expect(() => decode([header, rows[1], rows[0], ...rows.slice(2)].join('\n')))
      .toThrow('Invalid BIS GLI quarter: 2024-Q4');
    expect(() => decode(withFirstRow(rows[0].replace('Q3', 'Q5'))))
      .toThrow('Invalid BIS GLI quarter: 2024-Q5');
  });

  it('rejects empty, extra and over-precise observations instead of filling or rounding them', () => {
    for (const row of [
      rows[0].replace('-1.200', ''), rows[0].replace('-1.200', '-1.2001'), `${rows[0]},0`,
      rows[0].replace('100.001', '1e7'), rows[0].replace('100.001', '9007199254740.992')
    ]) {
      expect(() => decode(withFirstRow(row))).toThrow('Invalid BIS GLI values for 2024-Q3');
    }
  });
});
