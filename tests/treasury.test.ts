import { expect, test, vi } from 'vitest';
import {
  analyzeTreasuryCurve, curves, maturityMonths, readTreasuryRealCurves,
  treasuryAccessed, treasuryThrough, treasuryYieldDomainBp
} from '../src/lib/treasury.ts';

const revised = vi.hoisted(() => {
  const first = { date: '2026-12-30', bp: Array.from({ length: 14 }, (_, i) => 260 + i) };
  const dates = [first, { date: '2026-12-31', bp: first.bp.map(bp => bp + 3) }, {
    date: '2027-01-04', bp: first.bp.map((bp, i) => bp + [5, 12, 18, 14, 16, 14, 8, 1, 0, -3, -3, -2, 0, 302][i])
  }];
  const real = [[35, 157, 171, 183, 199], [139, 158, 172, 185, 201], [143, 159, 166, 185, 205]]
    .map(bp => [...Array<null>(9).fill(null), ...bp]);
  return { dates, real };
});

vi.mock('../src/lib/markets/treasury.json', () => ({ default: {
  through: '2027-01-04', accessed: '2027-01-06', data: JSON.stringify({ curves: revised.dates, realCurves: revised.real })
} }));

const [first, , last] = revised.dates;
const realIndices = [9, 10, 11, 12, 13];

test('the generated edition supplies exactly the revised sessions, yields and access metadata', () => {
  expect(maturityMonths).toEqual([1, 1.5, 2, 3, 4, 6, 12, 24, 36, 60, 84, 120, 240, 360]);
  expect(curves).toStrictEqual(revised.dates);
  expect(treasuryThrough).toBe('2027-01-04');
  expect(treasuryAccessed).toBe('2027-01-06');
  expect(curves.map(row => analyzeTreasuryCurve(row).real.primary?.bp)).toStrictEqual(revised.real);
});

function nominalAnalysis(...args: Parameters<typeof analyzeTreasuryCurve>) {
  const { real: _real, ...nominal } = analyzeTreasuryCurve(...args);
  return nominal;
}

test('Treasury differences and spread changes are in basis points, independent of selection order', () => {
  const expected = {
    earlier: first,
    later: last,
    changesBp: [5, 12, 18, 14, 16, 14, 8, 1, 0, -3, -3, -2, 0, 302],
    spreads: [
      { shortMonths: 24, bp: 1, earlierBp: 4, changeBp: -3 },
      { shortMonths: 3, bp: -8, earlierBp: 8, changeBp: -16 }
    ]
  };
  expect(nominalAnalysis(last, first)).toStrictEqual(expected);
  expect(nominalAnalysis(first, last)).toStrictEqual(expected);
});

test('one Treasury session has spreads without a comparison; equal dates have zero changes', () => {
  expect(nominalAnalysis(last)).toStrictEqual({
    earlier: undefined,
    later: last,
    changesBp: undefined,
    spreads: [
      { shortMonths: 24, bp: 1, earlierBp: undefined, changeBp: undefined },
      { shortMonths: 3, bp: -8, earlierBp: undefined, changeBp: undefined }
    ]
  });
  expect(nominalAnalysis(last, last)).toStrictEqual({
    earlier: last,
    later: last,
    changesBp: Array(14).fill(0),
    spreads: [
      { shortMonths: 24, bp: 1, earlierBp: 1, changeBp: 0 },
      { shortMonths: 3, bp: -8, earlierBp: -8, changeBp: 0 }
    ]
  });
});

test('Treasury real yields and compensation remain aligned to exactly the five common maturities', () => {
  const observed = curves.map(row => analyzeTreasuryCurve(row).real.primary?.compensationBp);
  expect(observed).toStrictEqual([
    [...Array(9).fill(null), 234, 113, 100, 89, 74],
    [...Array(9).fill(null), 133, 115, 102, 90, 75],
    [...Array(9).fill(null), 123, 108, 103, 87, 370]
  ]);
});

const realHeader = 'Date,"5 YR","7 YR","10 YR","20 YR","30 YR"';
const latestRealRow = '01/04/2027,1.43,1.59,1.66,1.85,2.05';
const remainingRealRows = ['12/31/2026,1.39,1.58,1.72,1.85,2.01', '12/30/2026,0.35,1.57,1.71,1.83,1.99'];

function csvWithLatestRow(row: string) {
  return [realHeader, row, ...remainingRealRows].join('\n');
}

const realCsv = csvWithLatestRow(latestRealRow);

test('the real CSV joins by session and column name, independently of source order', () => {
  const reordered = [realHeader, ...[latestRealRow, ...remainingRealRows].reverse()]
    .map(line => {
      const [date, five, seven, ten, twenty, thirty] = line.split(',');
      return [date, ten, thirty, seven, twenty, five].join(',');
    }).join('\r\n');
  const expected = new Map(revised.dates.map((row, i) => [row.date, revised.real[i]]));
  expect(readTreasuryRealCurves(reordered)).toEqual(expected);
  expect(readTreasuryRealCurves(realCsv)).toEqual(expected);
});

test.each([
  ['an unexpected session', csvWithLatestRow(latestRealRow.replace('01/04/', '01/05/')), 'Unexpected Treasury real date: 2027-01-05'],
  ['a missing session', [realHeader, ...remainingRealRows].join('\n'), 'Missing Treasury real date: 2027-01-04'],
  ['a duplicate session', csvWithLatestRow(remainingRealRows[0]), 'Duplicate Treasury real date: 2026-12-31'],
  ['a malformed date', csvWithLatestRow(latestRealRow.replace('01/04/2027', '2027-01-04')), 'Invalid Treasury real date: 2027-01-04'],
  ['a missing term header', realCsv.replace(',"5 YR"', ''), 'Unexpected Treasury real CSV header'],
  ['a duplicate term header', realCsv.replace('"7 YR"', '"5 YR"'), 'Unexpected Treasury real CSV header'],
  ['an unmatched term header', realCsv.replace('"5 YR"', '"3 YR"'), 'Unexpected Treasury real CSV header'],
  ['a missing value column', csvWithLatestRow(latestRealRow.replace(',1.43', '')), 'Unexpected Treasury real CSV row'],
  ['an extra value column', csvWithLatestRow(`${latestRealRow},0.00`), 'Unexpected Treasury real CSV row'],
  ['an empty yield', csvWithLatestRow(latestRealRow.replace('1.43', '')), 'Invalid Treasury real yield: 2027-01-04'],
  ['fractional basis points', csvWithLatestRow(latestRealRow.replace('1.43', '1.431')), 'Invalid Treasury real yield: 2027-01-04'],
  ['an unsafe basis-point integer', csvWithLatestRow(latestRealRow.replace('1.43', '90071992547409.92')), 'Invalid Treasury real yield: 2027-01-04']
])('rejects %s in the real Treasury CSV', (_, csv, message) => {
  expect(() => readTreasuryRealCurves(csv)).toThrow(new Error(message));
});

test('real yield and inflation compensation changes keep their chronological sign at the selected maturity', () => {
  const tenYears = 11;
  const forward = analyzeTreasuryCurve(last, first);
  const reversed = analyzeTreasuryCurve(first, last);
  expect([first.bp[tenYears], last.bp[tenYears], forward.changesBp?.[tenYears]]).toEqual([271, 269, -2]);
  expect([forward.real.comparison?.bp[tenYears], forward.real.primary?.bp[tenYears], forward.real.changesBp?.[tenYears]])
    .toEqual([171, 166, -5]);
  expect([forward.real.comparison?.compensationBp[tenYears], forward.real.primary?.compensationBp[tenYears],
    forward.real.compensationChangesBp?.[tenYears]]).toEqual([100, 103, 3]);
  expect(reversed.real).toStrictEqual({ ...forward.real, primary: forward.real.comparison, comparison: forward.real.primary });
  expect(forward.real.changesBp?.slice(0, 9)).toEqual(Array(9).fill(null));
  expect(forward.real.compensationChangesBp?.slice(0, 9)).toEqual(Array(9).fill(null));
});

test('without a real comparison changes are absent; equal sessions have zero changes only at common maturities', () => {
  const single = analyzeTreasuryCurve(last).real;
  expect(single.comparison).toBeUndefined();
  expect(single.changesBp).toBeUndefined();
  expect(single.compensationChangesBp).toBeUndefined();
  const equal = analyzeTreasuryCurve(last, last).real;
  const expected = maturityMonths.map((_, i) => realIndices.includes(i) ? 0 : null);
  expect(equal.changesBp).toEqual(expected);
  expect(equal.compensationChangesBp).toEqual(expected);
});

test('one stable Treasury plot domain spans every nominal and real yield, excluding unmatched maturities', () => {
  expect(treasuryYieldDomainBp).toEqual([35, 575]);
});
