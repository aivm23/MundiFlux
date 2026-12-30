import { beforeEach, expect, test, vi } from 'vitest';
import { readTic, readTicSelections } from '../src/lib/tic.ts';
import { load } from '../src/routes/[lang=locale]/capital/+page.server.ts';

const { env, exists, read } = vi.hoisted(() => ({
  env: { dev: true, building: false },
  exists: vi.fn(),
  read: vi.fn()
}));

vi.mock('$app/env', () => env);
vi.mock('node:fs', () => ({ existsSync: exists }));
vi.mock('node:fs/promises', () => ({ readFile: read }));

// Only the SLT columns used here. All amounts are synthetic, in millions of USD.
const fields = (suffix: string) => ['total', 'treas', 'agcy', 'corp', 'eqty'].map(k => `for_lt_${k}_${suffix}`);
const header = (table: number, fields: string[]) => [
  `Table ${table}: Test`, 'All Countries and International and Regional Organizations',
  'Millions of dollars', '', '', '', '', '', ['country', 'country_code', 'date', ...fields].join('\t')
].join('\r\n');
const gross = [
  header(4, [...fields('sale'), ...fields('pur')]),
  'Spain\t12505\t2023-02\t1\t1\t0\t0\t0\t4\t4\t0\t0\t0',
  'Grand Total\t99996\t2023-02\t20\t5\t0\t5\t10\t24\t12\t0\t8\t4'
].join('\r\n');
const control = [
  header(1, ['for_lt_total_pos', ...fields('net')]),
  'Grand Total\t99996\t2023-02\t600\t-4\t-7\t0\t-3\t6',
  'Grand Total\t99996\t2023-01\t500\tn.a.\tn.a.\tn.a.\tn.a.\tn.a.'
].join('\r\n');

test('foreign purchases are US sales; the total excludes country rows and changes in holdings', () => {
  expect(readTic(gross, control)).toEqual([{
    month: '2023-02',
    total: { purchases: 20, sales: 24, net: -4 },
    treas: { purchases: 5, sales: 12, net: -7 },
    agcy: { purchases: 0, sales: 0, net: 0 },
    corp: { purchases: 5, sales: 8, net: -3 },
    eqty: { purchases: 10, sales: 4, net: 6 }
  }]);
});

test('the SLT series starts in February 2023 with one matching observation per month', () => {
  const row = gross.split('\n').at(-1)!;
  expect(() => readTic(gross + '\n' + row.replace('2023-02', '2023-01'), control)).toThrow();
  expect(() => readTic(gross + '\n' + row, control)).toThrow();
  expect(() => readTic(gross.replace('99996\t2023-02', '99996\t2023-04'), control.replace('2023-02', '2023-04'))).toThrow();
  expect(() => readTic(gross, control.replace('2023-02', '2023-03'))).toThrow();
});

test('rejects holdings, wrong units, missing values and unreconciled totals or components', () => {
  expect(() => readTic(control, control)).toThrow();
  expect(() => readTic(gross.replace('Millions', 'Billions'), control)).toThrow();
  expect(() => readTic(gross.replace('for_lt_total_sale', 'for_lt_total_pos'), control)).toThrow();
  expect(() => readTic(gross.replace('5\t0\t5', '5\tn.a.\t5'), control)).toThrow();
  const shifted = gross.replace('20\t5', '21\t5').replace('24\t12', '25\t12');
  expect(() => readTic(shifted, control)).toThrow('TIC breakdown mismatch');
  expect(() => readTic(gross, control.replace('-4', '4'))).toThrow();
  expect(() => readTic(gross, control.replace('-7', '-6'))).toThrow();
});

const markets = [
  ['Grand Total', '99996', 40], ['Japan', '42609', 2], ['United Kingdom', '13005', 4],
  ['Canada', '29998', 6], ['Switzerland', '12688', 8], ['Spain', '12505', 10],
  ['Other Total', '99995', 12], ['France', '13205', 14]
] as const;
const months = ['2023-02', '2023-03'];
const row = (table: 1 | 4, name: string, code: string, month: string, buys: number, sells = 5, key = 'eqty') => {
  const amounts = (value: number) => [value, ...['treas', 'agcy', 'corp', 'eqty'].map(k => k === key ? value : 0)];
  return [name, code, month, ...(table === 4 ? [...amounts(buys), ...amounts(sells)]
    : [999, ...amounts(buys - sells)])].join('\t');
};
const input = (table: 1 | 4) => [
  table === 4 ? header(4, [...fields('sale'), ...fields('pur')]) : header(1, ['for_lt_total_pos', ...fields('net')]),
  ...markets.flatMap(([name, code, buys]) => months.map((month, i) => row(table, name, code, month, buys + i))),
  ...(table === 1 ? ['Japan\t42609\t2023-01\t999\tn.a.\tn.a.\tn.a.\tn.a.\tn.a.'] : [])
].join('\n');
const transactions = input(4);
const controls = input(1);
const expected = (buys: number) => months.map((month, i) => ({
  month,
  total: { purchases: buys + i, sales: 5, net: buys + i - 5 },
  treas: { purchases: 0, sales: 0, net: 0 },
  agcy: { purchases: 0, sales: 0, net: 0 },
  corp: { purchases: 0, sales: 0, net: 0 },
  eqty: { purchases: buys + i, sales: 5, net: buys + i - 5 }
}));

const otherCounterparties = [
  { country: 'GB', series: expected(4) },
  { country: 'CA', series: expected(6) },
  { country: 'CH', series: expected(8) }
];

function withJapanTrades(i: number, buys: number, sells: number, key = 'eqty') {
  const japanRow = (table: 1 | 4, purchases: number, sales: number, instrument = 'eqty') =>
    row(table, 'Japan', '42609', months[i], purchases, sales, instrument);
  return readTicSelections(
    transactions.replace(japanRow(4, 2 + i, 5), japanRow(4, buys, sells, key)),
    controls.replace(japanRow(1, 2 + i, 5), japanRow(1, buys, sells, key))
  );
}

test.each([
  ['both gross amounts despite a small reconciled net', 0, 102, 105, 'eqty'],
  ['purchases above February even if they fit March', 0, 41, 5, 'eqty'],
  ['sales above March even if purchases equal the aggregate', 1, 41, 6, 'eqty'],
  ['Treasury purchases despite fitting the combined total', 1, 1, 0, 'treas'],
  ['Treasury sales despite fitting the combined total', 1, 0, 1, 'treas']
] as const)('omits a reconciled country for %s', (_reason, i, buys, sells, key) => {
  expect(withJapanTrades(i, buys, sells, key)).toEqual({
    series: expected(40), unavailableCounterparties: true, counterparties: otherCounterparties
  });
});

test('allows equality in a gross amount and does not bound net trades by the aggregate net', () => {
  const [feb, mar] = expected(2);
  const trade = { purchases: 40, sales: 0, net: 40 };
  expect(withJapanTrades(0, 40, 0)).toEqual({
    series: expected(40), unavailableCounterparties: false,
    counterparties: [{ country: 'JP', series: [{ ...feb, total: trade, eqty: trade }, mar] }, ...otherCounterparties]
  });
});

beforeEach(() => {
  Object.assign(env, { dev: true, building: false });
  exists.mockReset().mockReturnValue(true);
  read.mockReset().mockImplementation(async (file: string) =>
    file === 'tic-local/slt_table4.txt' ? transactions : controls);
});

test('local Capital keeps the official aggregate and offers only the four exact, reconciled counterparties', async () => {
  expect(await load()).toEqual({
    sample: false, series: expected(40), unavailableCounterparties: false,
    counterparties: [{ country: 'JP', series: expected(2) }, ...otherCounterparties]
  });
  expect(exists.mock.calls).toEqual([['tic-local']]);
  expect(read.mock.calls).toEqual([
    ['tic-local/slt_table4.txt', 'utf8'], ['tic-local/slt_table1.txt', 'utf8']
  ]);
});

const japan = 'Japan\t42609\t2023-03';
const editJapan = (text: string, change: (line: string) => string) =>
  text.split('\n').map(line => line.startsWith(japan + '\t') ? change(line) : line).join('\n');
const unchanged = (value: string) => value;
const omit = () => '';

test.each([
  ['wrong English name', (line: string) => line.replace('Japan', 'Other'), unchanged],
  ['wrong official code', unchanged, (line: string) => line.replace('42609', '42608')],
  ['duplicate month', (line: string) => line + '\n' + line, unchanged],
  ['missing control month', unchanged, omit],
  ['truncation', omit, omit],
  ['gap in both tables', (line: string) => line.replace('2023-03', '2023-04'),
    (line: string) => line.replace('2023-03', '2023-04')],
  ['invalid gross amount', (line: string) => line.replace(/\t5$/, '\tn.a.'), unchanged],
  ['total net sign mismatch', unchanged, (line: string) => line.replace('\t999\t-2', '\t999\t2')],
  ['instrument net mismatch', unchanged, (line: string) => line.replace(/-2$/, '-1')],
  ['both gross totals wrong despite matching net', (line: string) =>
    line.replace('\t3\t0\t0\t0\t3\t5\t', '\t4\t0\t0\t0\t3\t6\t'), unchanged]
] as const)('local Capital omits an entire counterparty for %s', async (_reason, editGross, editControl) => {
  read.mockResolvedValueOnce(editJapan(transactions, editGross))
    .mockResolvedValueOnce(editJapan(controls, editControl));
  expect(await load()).toEqual({
    sample: false, series: expected(40), unavailableCounterparties: true,
    counterparties: otherCounterparties
  });
});

test('local Capital still rejects a missing original or an unreconciled aggregate', async () => {
  const missing = Object.assign(new Error('Missing TIC original.'), { code: 'ENOENT' });
  read.mockRejectedValueOnce(missing);
  await expect(load()).rejects.toBe(missing);
  read.mockResolvedValueOnce(transactions).mockResolvedValueOnce(controls.replace('\t999\t35\t', '\t999\t34\t'));
  await expect(load()).rejects.toThrow('TIC net mismatch: 2023-02 total.');
});

test.each([
  { dev: true, building: true }, { dev: false, building: true }, { dev: false, building: false }
])('Capital uses only the sample and never probes the TIC directory under %j', async flags => {
  Object.assign(env, flags);
  const data = await load();
  expect(data).toMatchObject({ sample: true, counterparties: [], unavailableCounterparties: false });
  expect(data.series).toHaveLength(12);
  expect(exists).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
});

test('without the local directory Capital still shows just the synthetic aggregate', async () => {
  exists.mockReturnValue(false);
  const data = await load();
  expect(data).toMatchObject({ sample: true, counterparties: [], unavailableCounterparties: false });
  expect(data.series).toHaveLength(12);
  expect(exists.mock.calls).toEqual([['tic-local']]);
  expect(read).not.toHaveBeenCalled();
});
