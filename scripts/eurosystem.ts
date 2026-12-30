import { sourceCsv } from './sourceCsv.ts';
import { csvFields, isReferenceDate, rateThousandths, readBalances, validateRateDate, type RatePair, type RateSnapshot } from '../src/lib/eurosystemData.ts';

type Load = (url: string) => Promise<Uint8Array>;
const firstYear = 2026;
const firstDay = `${firstYear}-01-01`;
const euroApi = 'https://data-api.ecb.europa.eu/service/data';
const dfrKey = 'FM.D.U2.EUR.4F.KR.DFR.LEV';
const estrKey = 'EST.B.EU000A2X2A25.WT';
// The preceding year is needed to recover the date the opening DFR took effect.
const dfrUrl = `${euroApi}/FM/D.U2.EUR.4F.KR.DFR.LEV?format=csvdata&startPeriod=2025-01-01`;
const estrUrl = `${euroApi}/EST/B.EU000A2X2A25.WT?format=csvdata&startPeriod=${firstDay}`;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const maxAnnualBytes = 1024 * 1024; // The ECB 2026 member is under 20 KiB.

function validateCut(asOf: string) {
  if (!isReferenceDate(asOf) || asOf < firstDay) throw Error(`Invalid asOf: ${asOf}`);
}

function balanceCsv(archive: Uint8Array, year: number) {
  return sourceCsv(archive, `liq_daily_${year}.csv`, Error(`Invalid ECB balances ZIP for ${year}`),
    { archiveLimit: maxAnnualBytes, csvLimit: maxAnnualBytes, descriptor: false });
}

export async function balancesEdition(load: Load, asOf: string) {
  validateCut(asOf);
  const rows: ReturnType<typeof readBalances> = [];
  for (let year = firstYear; year <= Number(asOf.slice(0, 4)); year++) {
    const url = `https://www.ecb.europa.eu/stats/pdf/monetary/lm/liq_daily_${year}.zip`;
    const observations = readBalances(balanceCsv(await load(url), year), String(year));
    rows.push(...observations.filter(row => row.date <= asOf));
  }
  const through = rows.at(-1)?.date;
  if (!through) throw Error(`No ECB balances through ${asOf}`);
  return { through, data: JSON.stringify(rows) };
}

function sdmxRates(bytes: Uint8Array, series: keyof RateSnapshot) {
  const deposit = series === 'depositFacility';
  const decimals = deposit ? 2 : 3;
  const [header, ...rows] = utf8.decode(bytes).replace(/(?:\r?\n)+$/, '').split(/\r?\n/);
  const columns = csvFields(header);
  const indices = ['KEY', 'TIME_PERIOD', 'OBS_VALUE', deposit ? 'UNIT' : 'UNIT_MEASURE', 'UNIT_MULT']
    .map(field => columns?.indexOf(field) ?? -1);
  if (!columns || columns.includes('') || new Set(columns).size !== columns.length || indices.includes(-1)) {
    throw Error(`Invalid ECB ${series} header`);
  }

  const observations: [...RatePair, thousandths: number][] = [];
  let previous = '';
  for (const row of rows) {
    const cells = csvFields(row);
    const [key, date, raw, unit, multiplier] = indices.map(index => cells?.[index] ?? '');
    if (cells?.length !== columns.length || key !== (deposit ? dfrKey : estrKey) ||
        unit !== (deposit ? 'PCPA' : 'PC') || multiplier !== '0') {
      throw Error(`Invalid ECB ${series} observation for ${date}`);
    }
    validateRateDate(series, date, previous);
    // The DFR source supplies calendar days. A gap could hide the actual effective date.
    if (deposit && previous && Date.parse(date) - Date.parse(previous) !== 86_400_000) {
      throw Error(`Missing ECB depositFacility observation after ${previous}`);
    }
    previous = date;
    if (!deposit && raw === '') continue;
    const match = /^(-?\d+)(?:\.(\d+))?$/.exec(raw);
    const value = match ? `${match[1]}.${(match[2] ?? '').padEnd(decimals, '0')}` : raw;
    const thousandths = rateThousandths(series, date, value); // Validate the reader's precision without rounding.
    observations.push([date, value, thousandths]);
  }
  return observations;
}

export async function ratesEdition(load: Load, asOf: string) {
  validateCut(asOf);
  const [dfr, estrBytes] = await Promise.all([load(dfrUrl), load(estrUrl)]);
  const daily = sdmxRates(dfr, 'depositFacility');
  const coverage = daily.at(-1)?.[0] ?? '';
  const estr = sdmxRates(estrBytes, 'estr').filter(([date]) => date >= firstDay && date <= asOf && date <= coverage);
  const through = estr.at(-1)?.[0];
  if (!through) throw Error(`No ECB rates through ${asOf}`);

  const changes = daily.filter(([date, , thousandths], index) => date <= through && thousandths !== daily[index - 1]?.[2]);
  const opening = changes.findLastIndex(([date]) => date <= firstDay);
  if (opening < 0) throw Error(`No deposit facility rate in force on ${firstDay}`);
  return { through, data: JSON.stringify({
    depositFacility: changes.slice(opening).map(([date, value]) => [date, value]),
    estr: estr.map(([date, value]) => [date, value])
  }) };
}
