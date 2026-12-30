import { sourceCsv } from './sourceCsv.ts';
import {
  creditQuarter, creditQuarterIndex, dollarCreditFields, dollarCreditHeader, dollarCreditQuarters, parseDollarCredit
} from '../src/lib/dollarCreditData.ts';

const base = 'https://data.bis.org/static/bulk/WS_GLI_csv_';
const archiveLimit = 8 * 1024 * 1024;
const csvLimit = 32 * 1024 * 1024;
const dimensions = ['FREQ', 'CURR_DENOM', 'BORROWERS_CTY', 'BORROWERS_SECTOR',
  'LENDERS_SECTOR', 'L_POS_TYPE', 'L_INSTR', 'UNIT_MEASURE'];
const fields = new Set(dollarCreditFields);
type Projection = 'col' | 'flat';
type Observations = Map<number, Map<string, string>>;

function archiveCsv(bytes: Uint8Array, projection: Projection) {
  return sourceCsv(bytes, `WS_GLI_csv_${projection}.csv`, Error(`Invalid BIS GLI ${projection} ZIP`),
    { archiveLimit, csvLimit, descriptor: true });
}

function* csvRows(csv: string, projection: Projection) {
  const token = /"([^"]*(?:""[^"]*)*)"|([^",\r\n]*)/y;
  let row: string[] = [];
  while (token.lastIndex < csv.length || row.length) {
    const cell = token.exec(csv)!;
    const end = token.lastIndex;
    const next = csv[end];
    row.push(cell[1]?.replaceAll('""', '"') ?? cell[2]);
    if (next === ',') {
      token.lastIndex++;
      continue;
    }
    if (next === '\n') token.lastIndex++;
    else if (next === '\r' && csv[end + 1] === '\n') token.lastIndex += 2;
    else if (next !== undefined) throw Error(`Invalid BIS GLI ${projection} row`);
    yield row;
    row = [];
  }
}

function observations(csv: string, projection: Projection): Observations {
  const wide = projection === 'col';
  const rows = csvRows(csv, projection);
  const head = rows.next().value;
  const invalid = Error(`Unexpected BIS GLI ${projection} columns`);
  if (!head) throw invalid;
  const columns = wide ? head : head.map(name => name.split(':', 1)[0]);
  const required = [...dimensions, 'UNIT_MULT', ...(wide ? ['Series'] :
    ['STRUCTURE', 'STRUCTURE_ID', 'ACTION', 'TIME_PERIOD', 'OBS_VALUE'])];
  if (columns.some(name => !name) || new Set(columns).size !== columns.length ||
      required.some(name => !columns.includes(name))) throw invalid;
  const seriesColumn = columns.indexOf('Series');
  const periods = wide ? columns.slice(seriesColumn + 1) : [];
  if (wide && (!periods.length || periods.some(quarter => !/^\d{4}-Q[1-4]$/.test(quarter)) ||
      required.some(name => columns.indexOf(name) > seriesColumn))) throw invalid;
  const indices = new Map(required.map(name => [name, columns.indexOf(name)]));
  const data: Observations = new Map();
  const seen = new Set<string>();
  const widePeriods = periods.map(creditQuarterIndex);
  for (const row of rows) {
    if (row.length !== columns.length) throw Error(`Invalid BIS GLI ${projection} row`);
    const cell = (name: string) => row[indices.get(name)!];
    const code = (name: string) => wide ? cell(name) : cell(name).split(': ', 1)[0];
    const key = dimensions.map(code).join('.');
    if (wide) {
      const series = cell('Series').replaceAll(':', '.');
      if ((fields.has(key) || fields.has(series)) && series !== key) throw Error('Invalid BIS GLI col series');
    }
    if (!fields.has(key)) continue;
    if (code('UNIT_MULT') !== (key.endsWith('.USD') ? '6' : '0')) throw Error(`Invalid BIS GLI ${projection} unit`);
    if (wide) {
      if (seen.has(key)) throw Error(`Duplicate BIS GLI series: ${key}`);
      seen.add(key);
      widePeriods.forEach((quarter, i) => record(quarter, key, row[seriesColumn + 1 + i]));
    } else {
      if (cell('STRUCTURE') !== 'dataflow' || code('STRUCTURE_ID') !== 'BIS:WS_GLI(1.0)' || cell('ACTION') !== 'I') {
        throw Error('Invalid BIS GLI flat dataflow');
      }
      record(creditQuarterIndex(cell('TIME_PERIOD')), key, cell('OBS_VALUE'));
    }
  }
  return data;

  function record(quarter: number, key: string, value: string) {
    let period = data.get(quarter);
    if (!period) data.set(quarter, period = new Map());
    if (period.has(key)) throw Error(`Duplicate BIS GLI figure: ${creditQuarter(quarter)} ${key}`);
    period.set(key, value);
  }
}

export async function creditEdition(load: (url: string) => Promise<Uint8Array>, asOf: string) {
  const date = Date.parse(asOf);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || !Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== asOf) {
    throw Error('Invalid BIS GLI asOf date');
  }
  const closed = ['03-31', '06-30', '09-30', '12-31'].filter(end => asOf.slice(5) >= end).length;
  const cutoff = Number(asOf.slice(0, 4)) * 4 + closed - 1;
  const col = observations(archiveCsv(await load(`${base}col.zip`), 'col'), 'col');
  const flat = observations(archiveCsv(await load(`${base}flat.zip`), 'flat'), 'flat');
  let latest = -1;
  // Either projection can announce a quarter, but neither can complete it alone.
  for (const quarter of new Set([...col.keys(), ...flat.keys()])) {
    if (quarter > cutoff) continue;
    for (const key of dollarCreditFields) {
      const wide = col.get(quarter)?.get(key);
      const long = flat.get(quarter)?.get(key);
      if (wide || long) latest = Math.max(latest, quarter);
      if (wide && long && wide !== long) throw Error(`Mismatched BIS GLI figure: ${creditQuarter(quarter)} ${key}`);
    }
  }
  if (latest < 0) throw Error('No BIS GLI observations on or before asOf');
  const rows = [dollarCreditHeader];
  for (let index = latest - dollarCreditQuarters + 1; index <= latest; index++) {
    const quarter = creditQuarter(index);
    const values = dollarCreditFields.map(key => {
      const value = col.get(index)?.get(key);
      if (!value || !flat.get(index)?.get(key)) throw Error(`Incomplete BIS GLI quarter: ${quarter}`);
      return value;
    });
    rows.push([quarter, ...values].join(','));
  }
  const through = creditQuarter(latest);
  const data = rows.join('\n') + '\n';
  parseDollarCredit(data, through);
  return { through, data };
}
