export const maturityMonths = [1, 1.5, 2, 3, 4, 6, 12, 24, 36, 60, 84, 120, 240, 360];
const realMonths = [60, 84, 120, 240, 360];
const realIndices = realMonths.map(months => maturityMonths.indexOf(months));
if (realIndices.includes(-1)) throw Error('Missing nominal maturity for Treasury real yield');

export const treasuryFields = {
  nominal: maturityMonths.map(months => {
    if (months === 1.5) return { csv: '1.5 Month', xml: 'BC_1_5MONTH' };
    return months < 12
      ? { csv: `${months} Mo`, xml: `BC_${months}MONTH` }
      : { csv: `${months / 12} Yr`, xml: `BC_${months / 12}YEAR` };
  }),
  real: realMonths.map(months => ({ csv: `${months / 12} YR`, xml: `TC_${months / 12}YEAR` }))
};
export type TreasuryKind = keyof typeof treasuryFields;
export type TreasuryData = {
  curves: { date: string; bp: number[] }[];
  // Same session index as curves and same maturity index as its bp; null means there is no real tenor.
  realCurves: (number | null)[][];
};

export function treasuryYieldBp(value: string, kind: TreasuryKind, date: string) {
  const bp = Number(value.replace('.', ''));
  if (!/^-?\d+\.\d{2}$/.test(value) || !Number.isSafeInteger(bp)) {
    throw Error(`Invalid Treasury ${kind} yield: ${date}`);
  }
  return bp;
}

export function readTreasuryCsv(csv: string, kind: TreasuryKind, expectedDates?: ReadonlySet<string>) {
  const [header, ...rows] = csv.replace(/\r?\n$/, '').split(/\r?\n/);
  const [dateColumn, ...columns] = header.split(',');
  const columnIndices = treasuryFields[kind].map(field => columns.indexOf(`"${field.csv}"`));
  if (dateColumn !== 'Date' || columns.length !== columnIndices.length || columnIndices.includes(-1)) {
    throw Error(`Unexpected Treasury ${kind} CSV header`);
  }

  const byDate = new Map<string, number[]>();
  for (const row of rows) {
    const [referenceDate, ...values] = row.split(',');
    if (values.length !== columns.length) throw Error(`Unexpected Treasury ${kind} CSV row`);
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(referenceDate);
    if (!match) throw Error(`Invalid Treasury ${kind} date: ${referenceDate}`);
    const [, month, day, year] = match;
    const date = `${year}-${month}-${day}`;
    if (expectedDates && !expectedDates.has(date)) throw Error(`Unexpected Treasury ${kind} date: ${date}`);
    if (byDate.has(date)) throw Error(`Duplicate Treasury ${kind} date: ${date}`);
    byDate.set(date, columnIndices.map(i => treasuryYieldBp(values[i], kind, date)));
  }
  for (const date of expectedDates ?? []) {
    if (!byDate.has(date)) throw Error(`Missing Treasury ${kind} date: ${date}`);
  }
  return byDate;
}

export function alignTreasuryRealBp(realBp: readonly number[]) {
  const bp = maturityMonths.map<number | null>(() => null);
  realIndices.forEach((index, i) => { bp[index] = realBp[i]; });
  return bp;
}

export function readTreasuryRealCurves(csv: string, nominalDates: ReadonlySet<string>) {
  return new Map([...readTreasuryCsv(csv, 'real', nominalDates)].map(([date, bp]) =>
    [date, alignTreasuryRealBp(bp)] as const));
}
