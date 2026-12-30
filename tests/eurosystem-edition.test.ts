import { spawnSync } from 'node:child_process';
import { zipSync } from 'fflate';
import { expect, test, vi } from 'vitest';
import { balancesEdition, ratesEdition } from '../scripts/eurosystem.ts';

const zipUrl = (year: number) => `https://www.ecb.europa.eu/stats/pdf/monetary/lm/liq_daily_${year}.zip`;
const dfrUrl = 'https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=csvdata&startPeriod=2025-01-01';
const estrUrl = 'https://data-api.ecb.europa.eu/service/data/EST/B.EU000A2X2A25.WT?format=csvdata&startPeriod=2026-01-01';
const encode = (text: string) => new TextEncoder().encode(text);
const load = (responses: Record<string, Uint8Array>) => vi.fn(async (url: string) => {
  if (!responses[url]) throw Error(`Unexpected URL: ${url}`);
  return responses[url];
});
const heading = '"Reference date","Marginal lending facility","Deposit facility","Other","Current accounts","Reserve requirements","Excess liquidity"';
const balancesCsv = (rows: string, header = heading) => `"Excel CSV """"date format""""",,,,,,\r\n${header}\r\n${rows}\r\n`;
const zip = (year: number, text: string, entry = `liq_daily_${year}.csv`) => zipSync({ [entry]: encode(text) });
const dfrKey = 'FM.D.U2.EUR.4F.KR.DFR.LEV';
const estrKey = 'EST.B.EU000A2X2A25.WT';
const dfrHeader = 'KEY,FREQ,REF_AREA,CURRENCY,PROVIDER_FM,INSTRUMENT_FM,PROVIDER_FM_ID,DATA_TYPE_FM,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT,UNIT_MULT,TITLE_COMPL';
const estrHeader = 'KEY,FREQ,BENCHMARK_ITEM,DATA_TYPE_EST,TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MEASURE,UNIT_MULT,TITLE_COMPL';
const dfr = (date: string, value: string) => `${dfrKey},D,U2,EUR,4F,KR,DFR,LEV,${date},${value},A,PCPA,0,"Deposit facility, per annum"`;
const estr = (date: string, value: string) => `${estrKey},B,EU000A2X2A25,WT,${date},${value},A,PC,0,"Euro short-term rate, Volume-weighted trimmed mean rate"`;
const dfrDays = [dfr('2025-12-30', '-0.5'), dfr('2025-12-31', '-0.25'), dfr('2026-01-01', '-0.25'),
  dfr('2026-01-02', '2'), dfr('2026-01-03', '2.00'), dfr('2026-01-04', '2.25'), dfr('2026-01-05', '2.25')];
const estrDays = [estr('2026-01-02', '1.93'), estr('2026-01-03', ''), estr('2026-01-05', '1.937'), estr('2026-01-06', '1.939')];
const rateSources = (deposit = dfrDays, shortTerm = estrDays) => load({
  [dfrUrl]: encode([dfrHeader, ...deposit].join('\r\n') + '\r\n'),
  [estrUrl]: encode([estrHeader, ...shortTerm].join('\n') + '\n')
});

test('runs with Node directly, without Vite loaders or JSON import attributes', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e',
    'import { balancesEdition, ratesEdition } from "./scripts/eurosystem.ts"; if (!balancesEdition || !ratesEdition) process.exit(1);'],
  { env: {}, encoding: 'utf8' });
  expect(result).toMatchObject({ status: 0, stdout: '', stderr: '' });
});

test('rolls annual balances forward without changing units, filling gaps, or recalculating excess', async () => {
  const source = load({
    [zipUrl(2026)]: zip(2026, balancesCsv('31/12/26,5,200,,100,50,246')),
    [zipUrl(2027)]: zip(2027, balancesCsv('04/01/27,7,210,,110,55,260\r\n06/01/27,3,220,,120,60,277'))
  });
  expect(await balancesEdition(source, '2027-01-05')).toEqual({ through: '2027-01-04', data: JSON.stringify([
    { date: '2026-12-31', currentAccounts: 100, reserveRequirements: 50, depositFacility: 200, marginalLendingFacility: 5, excessLiquidity: 246 },
    { date: '2027-01-04', currentAccounts: 110, reserveRequirements: 55, depositFacility: 210, marginalLendingFacility: 7, excessLiquidity: 260 }
  ]) });
  expect(source.mock.calls.flat()).toEqual([zipUrl(2026), zipUrl(2027)]);
});

test.each(['2026-02-30', '2026-1-01', '2025-12-31'])('rejects unusable asOf %s before calling either provider', async asOf => {
  const source = load({});
  await expect(balancesEdition(source, asOf)).rejects.toThrow(`Invalid asOf: ${asOf}`);
  await expect(ratesEdition(source, asOf)).rejects.toThrow(`Invalid asOf: ${asOf}`);
  expect(source).not.toHaveBeenCalled();
});

test.each([
  ['unsafe path', () => zip(2026, 'bad', '../liq_daily_2026.csv')],
  ['backslash path', () => zip(2026, 'bad', '..\\liq_daily_2026.csv')],
  ['another year', () => zip(2027, 'bad')],
  ['extra entry', () => zipSync({ 'liq_daily_2026.csv': encode('bad'), 'extra.csv': encode('bad') })],
  ['oversized entry', () => zip(2026, 'a'.repeat(1024 * 1024 + 1))],
  ['invalid ZIP', () => encode('<html>not a ZIP</html>')],
  ['mismatched local filename', () => { const bytes = zip(2026, 'bad'); bytes[30] = 65; return bytes; }],
  ['invalid CRC', () => { const bytes = zipSync({ 'liq_daily_2026.csv': encode('abc') }, { level: 0 }); bytes[48] = 65; return bytes; }]
] as const)('rejects the annual archive with %s', async (_case, bytes) => {
  await expect(balancesEdition(load({ [zipUrl(2026)]: bytes() }), '2026-12-31')).rejects.toThrow('Invalid ECB balances ZIP for 2026');
});

test.each([
  ['31/02/26,0,200,,100,50,250', heading, 'Invalid ECB observation for 31/02/26'],
  ['31/12/27,0,200,,100,50,250', heading, 'Invalid ECB observation for 31/12/27'],
  ['31/12/26,0,200,,100,50,250\n31/12/26,0,200,,100,50,250', heading, 'Non-increasing ECB reference date: 31/12/26'],
  ['31/12/26,0,200,,100,50', heading, 'Invalid ECB observation for 31/12/26'],
  ['31/12/26,0,200,,100,50,9007199254740992', heading, 'Invalid ECB observation for 31/12/26'],
  ['31/12/26,0,200,,100,50,250', heading.replace('Excess liquidity', 'Other excess'), 'Missing ECB column: Excess liquidity'],
  ['31/12/26,0,200,,100,50,250', heading.replace('Other', 'Excess liquidity'), 'Invalid ECB balances header']
])('rejects malformed balance observations or column declarations (%s)', async (rows, header, error) => {
  const source = load({ [zipUrl(2026)]: zip(2026, balancesCsv(rows, header)) });
  await expect(balancesEdition(source, '2026-12-31')).rejects.toThrow(error);
});

test('selects the latest balance reference, not the requested date, and rejects an empty cut', async () => {
  const source = load({ [zipUrl(2026)]: zip(2026, balancesCsv('05/01/26,0,200,,100,50,250')) });
  expect((await balancesEdition(source, '2026-01-06')).through).toBe('2026-01-05');
  await expect(balancesEdition(source, '2026-01-04')).rejects.toThrow('No ECB balances through 2026-01-04');
});

test('acquires only official rates independently, retaining the effective baseline, changes and €STR gaps', async () => {
  const source = rateSources();
  expect(await ratesEdition(source, '2026-01-10')).toEqual({ through: '2026-01-05', data: JSON.stringify({
    depositFacility: [['2025-12-31', '-0.25'], ['2026-01-02', '2.00'], ['2026-01-04', '2.25']],
    estr: [['2026-01-02', '1.930'], ['2026-01-05', '1.937']]
  }) });
  expect(source.mock.calls.flat()).toEqual([dfrUrl, estrUrl]);
  expect(await ratesEdition(rateSources(), '2026-01-04')).toEqual({ through: '2026-01-02', data: JSON.stringify({
    depositFacility: [['2025-12-31', '-0.25'], ['2026-01-02', '2.00']], estr: [['2026-01-02', '1.930']]
  }) });
});

test('does not record DFR spelling changes as effective rate changes', async () => {
  const deposit = [dfr('2025-12-31', '-0.25'), dfr('2026-01-01', '-0.25'), dfr('2026-01-02', '2'),
    dfr('2026-01-03', '02.00'), dfr('2026-01-04', '2.00')];
  const source = rateSources(deposit, [estr('2026-01-04', '1.95')]);
  expect(await ratesEdition(source, '2026-01-04')).toEqual({ through: '2026-01-04', data: JSON.stringify({
    depositFacility: [['2025-12-31', '-0.25'], ['2026-01-02', '2.00']],
    estr: [['2026-01-04', '1.950']]
  }) });
});

test('retains 2026 DFR and €STR history across rate year rollover', async () => {
  const deposit = Array.from({ length: 368 }, (_, i) => {
    const date = new Date(Date.UTC(2025, 11, 31 + i)).toISOString().slice(0, 10);
    return dfr(date, date < '2027-01-01' ? '2.5' : '2.75');
  });
  expect(await ratesEdition(rateSources(deposit, [estr('2026-12-31', '2.453'), estr('2027-01-01', '2.701')]), '2027-01-02'))
    .toEqual({ through: '2027-01-01', data: JSON.stringify({
      depositFacility: [['2025-12-31', '2.50'], ['2027-01-01', '2.75']], estr: [['2026-12-31', '2.453'], ['2027-01-01', '2.701']]
    }) });
});

test.each([
  [dfrDays, [estr('2026-01-02', '1.9361')], 'Invalid estr rate for 2026-01-02'],
  [dfrDays, [estr('2026-02-30', '')], 'Invalid estr date: 2026-02-30'],
  [dfrDays, [estr('2026-01-02', ''), estr('2026-01-02', '1.936')], 'Non-increasing estr date: 2026-01-02'],
  [dfrDays, [estr('2026-01-02', '1.936').replace('WT,B', 'XX,B')], 'Invalid ECB estr observation for 2026-01-02'],
  [dfrDays, [estr('2026-01-02', '1.936').replace(',PC,0,', ',PC,3,')], 'Invalid ECB estr observation for 2026-01-02'],
  [dfrDays, [estr('2026-01-02', '1.936').replace(/,A,.*$/, '')], 'Invalid ECB estr observation for 2026-01-02'],
  [dfrDays, [estr('2026-01-02', '')], 'No ECB rates through 2026-01-05'],
  [dfrDays.filter((_, i) => i !== 3), estrDays, 'Missing ECB depositFacility observation after 2026-01-01'],
  [dfrDays.slice(3), estrDays, 'No deposit facility rate in force on 2026-01-01'],
  [[dfr('2025-12-30', '2.005'), ...dfrDays.slice(1)], estrDays, 'Invalid depositFacility rate for 2025-12-30']
] satisfies [string[], string[], string][])('fails closed on malformed rate cuts (%#)', async (deposit, shortTerm, error) => {
  await expect(ratesEdition(rateSources(deposit, shortTerm), '2026-01-05')).rejects.toThrow(error);
});
