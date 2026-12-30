import { expect, test, vi } from 'vitest';
import type { RateSnapshot, readBalances } from '../src/lib/eurosystemData.ts';
import balances from '../src/lib/markets/balances.json';
import rates from '../src/lib/markets/rates.json';
import { euroRatesThrough, ratesForSession } from '../src/lib/euroRates.ts';

test('joins exact projected rates to balance sessions only through the rates reference date', () => {
  const expectedBalances: ReturnType<typeof readBalances> = JSON.parse(balances.data);
  const snapshot: RateSnapshot = JSON.parse(rates.data);
  const estrByDate = new Map(snapshot.estr.map(([date, value]) => [date, Math.round(Number(value) * 1000)]));
  expect(euroRatesThrough).toBe(rates.through);
  for (const { date } of expectedBalances) {
    if (date > rates.through) {
      expect(ratesForSession(date), date).toBeUndefined();
      continue;
    }
    const [, effective] = snapshot.depositFacility.filter(([from]) => from <= date).at(-1)!;
    const depositThousandths = Math.round(Number(effective) * 1000);
    const estrThousandths = estrByDate.get(date) ?? null;
    expect(ratesForSession(date), date).toEqual({
      estrThousandths, depositThousandths,
      spreadTenthsBp: estrThousandths === null ? null : estrThousandths - depositThousandths
    });
  }
});

test.each([
  ['2026-01-02', 1936, 2000, -64],
  ['2026-02-24', 1932, 2000, -68],
  ['2026-06-16', 1931, 2000, -69],
  ['2026-06-17', 2182, 2250, -68],
  ['2026-09-15', 2190, 2250, -60],
  ['2026-09-16', 2441, 2500, -59],
  ['2026-12-22', 2446, 2500, -54],
  ['2026-12-23', 2697, 2750, -53]
] as const)('uses the €STR reference and the rate in force on %s', async (date, estrThousandths, depositThousandths, spreadTenthsBp) => {
  const snapshot: RateSnapshot = {
    depositFacility: [['2025-12-01', '2.00'], ['2026-06-17', '2.25'], ['2026-09-16', '2.50'], ['2026-12-23', '2.75']],
    estr: [
      ['2026-01-02', '1.936'], ['2026-02-24', '1.932'], ['2026-06-16', '1.931'], ['2026-06-17', '2.182'],
      ['2026-09-15', '2.190'], ['2026-09-16', '2.441'], ['2026-12-22', '2.446'], ['2026-12-23', '2.697']
    ]
  };
  const dates = snapshot.estr.map(([day]) => day);
  const { ratesForSession: forDate } = await loadWithRates(snapshot, dates, '2026-12-23');
  expect(forDate(date)).toEqual({ estrThousandths, depositThousandths, spreadTenthsBp });
});

const fixture = {
  through: '2027-01-06',
  dates: ['2026-12-31', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'],
  snapshot: {
    depositFacility: [['2026-12-30', '2.50'], ['2027-01-05', '2.75']],
    estr: [['2027-01-04', '2.411'], ['2027-01-06', '2.693']]
  }
} satisfies { through: string; dates: string[]; snapshot: RateSnapshot };

async function loadWithRates(snapshot: RateSnapshot, dates = fixture.dates, through = fixture.through) {
  vi.resetModules();
  vi.doMock('../src/lib/markets/balances.json', () => ({ default: {
    through: dates.at(-1), accessed: '2027-01-08', data: JSON.stringify(dates.map(date => ({
      date, currentAccounts: 100, reserveRequirements: 50, depositFacility: 200, marginalLendingFacility: 5, excessLiquidity: 246
    })))
  } }));
  vi.doMock('../src/lib/markets/rates.json', () => ({ default: {
    through, accessed: '2027-01-07', data: JSON.stringify(snapshot)
  } }));
  try {
    return await import('../src/lib/euroRates.ts');
  } finally {
    vi.doUnmock('../src/lib/markets/rates.json');
    vi.doUnmock('../src/lib/markets/balances.json');
    vi.resetModules();
  }
}

test('does not invent rates when €STR is absent, rates lag, or there is no balance session', async () => {
  const { ratesForSession: forDate, euroRatesThrough: through, euroRatesAccessed: accessed } =
    await loadWithRates(fixture.snapshot);
  expect(forDate('2026-12-30')).toBeUndefined();
  expect(forDate('2026-12-31')).toEqual({ estrThousandths: null, depositThousandths: 2500, spreadTenthsBp: null });
  expect(forDate('2027-01-03')).toBeUndefined();
  expect(forDate('2027-01-04')).toEqual({ estrThousandths: 2411, depositThousandths: 2500, spreadTenthsBp: -89 });
  expect(forDate('2027-01-05')).toEqual({ estrThousandths: null, depositThousandths: 2750, spreadTenthsBp: null });
  expect(forDate('2027-01-06')).toEqual({ estrThousandths: 2693, depositThousandths: 2750, spreadTenthsBp: -57 });
  expect(forDate('2027-01-07')).toBeUndefined();
  expect(forDate('2027-01-08')).toBeUndefined();
  expect(through).toBe('2027-01-06');
  expect(accessed).toBe('2027-01-07');
});

test.each([
  ['estr', [['2027-02-30', '1.936']], 'Invalid estr date: 2027-02-30'],
  ['depositFacility', [['2026-6-11', '2.00']], 'Invalid depositFacility date: 2026-6-11'],
  ['estr', [['2027-01-04', '1.936'], ['2027-01-04', '1.936']], 'Non-increasing estr date: 2027-01-04'],
  ['depositFacility', [['2026-12-30', '2.00'], ['2026-12-30', '2.00']], 'Non-increasing depositFacility date: 2026-12-30'],
  ['estr', [['2027-01-06', '1.933'], ['2027-01-04', '1.936']], 'Non-increasing estr date: 2027-01-04'],
  ['depositFacility', [['2027-01-05', '2.25'], ['2026-12-30', '2.00']], 'Non-increasing depositFacility date: 2026-12-30'],
  ['estr', [['2027-01-04', '1.9361']], 'Invalid estr rate for 2027-01-04'],
  ['estr', [['2027-01-04', '1.93']], 'Invalid estr rate for 2027-01-04'],
  ['depositFacility', [['2026-12-30', '2.005']], 'Invalid depositFacility rate for 2026-12-30'],
  ['estr', [['2027-01-07', '2.697']], 'No balance session for estr date: 2027-01-07'],
  ['depositFacility', [['2027-01-04', '2.00']], 'No deposit facility rate in force on 2026-12-31']
] satisfies [keyof RateSnapshot, string[][], string][])('validates %s input %j', async (series, rows, error) => {
  await expect(loadWithRates({ ...fixture.snapshot, [series]: rows })).rejects.toThrow(new Error(error));
});
