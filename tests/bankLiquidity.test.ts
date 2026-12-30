import { expect, test, vi } from 'vitest';
import { bankLiquidity, excessFromComponents } from '../src/lib/bankLiquidity.ts';
import { readBalances } from '../src/lib/eurosystemData.ts';
import projection from '../src/lib/markets/balances.json';

const heading = 'Reference date,Marginal lending facility,Deposit facility,Other,Current accounts,Reserve requirements,Excess liquidity';
const amounts = { currentAccounts: 100, reserveRequirements: 50, depositFacility: 200, marginalLendingFacility: 5, excessLiquidity: 246 };
const parseDates = (dates: readonly string[]) => readBalances(['Date format', heading,
  ...dates.map(date => `${date},5,200,,100,50,246`)
].join('\n'), '2026');

test.each(['31/02/26', '29/02/26', '01/13/26'])('rejects impossible ECB date %s', date => {
  expect(() => parseDates([date])).toThrow(new Error(`Invalid ECB observation for ${date}`));
});

test.each([
  ['duplicate', ['28/02/26', '28/02/26'], '28/02/26'],
  ['descending', ['01/03/26', '28/02/26'], '28/02/26']
] as const)('rejects a %s date in the ECB cut', (_case, dates, rejected) => {
  expect(() => parseDates(dates)).toThrow(new Error(`Non-increasing ECB reference date: ${rejected}`));
});

test('valid increasing ECB dates may have gaps and retain the reported excess', () => {
  expect(parseDates(['31/01/26', '28/02/26', '01/03/26', '31/12/26'])).toEqual(
    ['2026-01-31', '2026-02-28', '2026-03-01', '2026-12-31'].map(date => ({ date, ...amounts }))
  );
});

test('loads all projected sessions and exact published amounts through the edition date', () => {
  const expected: ReturnType<typeof readBalances> = JSON.parse(projection.data);
  expect(bankLiquidity).toHaveLength(expected.length);
  expect(bankLiquidity).toEqual(expected);
  expect(bankLiquidity.at(-1)?.date).toBe(projection.through);
  expect(bankLiquidity.every(({ date, ...values }, i) =>
    (!i || date > bankLiquidity[i - 1].date) && Object.values(values).every(Number.isSafeInteger)
  )).toBe(true);
  expect(bankLiquidity.map(excessFromComponents)).toEqual(expected.map(row =>
    row.currentAccounts + row.depositFacility - (row.reserveRequirements + row.marginalLendingFacility)));
});

test('the components check never replaces the published excess, even when it differs', () => {
  const [february, december] = readBalances([
    'Date format', heading,
    '24/02/26,6,2400000,,64720,30000,2434716',
    '23/12/26,5,2000000,,88055,30000,2058050'
  ].join('\n'), '2026');
  expect(december.excessLiquidity).toBe(2058050);
  expect(excessFromComponents(december)).toBe(2058050);
  expect(february.excessLiquidity).toBe(2434716);
  expect(excessFromComponents(february)).toBe(2434714);
});

test('reads changed balances across a year boundary without filling absent sessions', async () => {
  const rows = ['2026-12-31', '2027-01-04'].map(date => ({ date, ...amounts }));
  vi.resetModules();
  vi.doMock('../src/lib/markets/balances.json', () => ({ default: {
    through: '2027-01-04', accessed: '2027-01-05', data: JSON.stringify(rows)
  } }));
  try {
    const { bankLiquidity: loaded, bankLiquidityAccessed, excessFromComponents: components } =
      await import('../src/lib/bankLiquidity.ts');
    expect(loaded).toHaveLength(rows.length);
    expect(loaded).toEqual(rows);
    expect(bankLiquidityAccessed).toBe('2027-01-05');
    expect(components(loaded[0])).toBe(245);
  } finally {
    vi.doUnmock('../src/lib/markets/balances.json');
    vi.resetModules();
  }
});
