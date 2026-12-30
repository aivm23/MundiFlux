import {
  alignTreasuryRealBp, readTreasuryCsv, treasuryFields, treasuryYieldBp,
  type TreasuryData, type TreasuryKind
} from '../src/lib/treasuryData.ts';

const source = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates';
const series = { nominal: 'daily_treasury_yield_curve', real: 'daily_treasury_real_yield_curve' };
const firstYear = 2026;
const decoder = new TextDecoder('utf-8', { fatal: true });

function validDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date;
}

function checkDate(date: string, year: number, kind: TreasuryKind) {
  if (!date.startsWith(`${year}-`) || !validDate(date)) throw Error(`Invalid Treasury ${kind} date: ${date}`);
}

function readXml(xml: string, kind: TreasuryKind, year: number) {
  let offset = 0;
  // Consume the Treasury Atom/OData envelope; never expand entities or follow links.
  function take(pattern: RegExp) {
    pattern.lastIndex = offset;
    const match = pattern.exec(xml);
    if (match) offset = pattern.lastIndex;
    return match;
  }
  const invalid = () => Error(`Invalid Treasury ${kind} XML`);
  const metadata = /\s*(?:<(title|id|updated)(?: type="text")?>[^<]*<\/\1>|<author><name\s*\/><\/author>|<link rel="(?:self|edit)"(?:\s+[a-z]+="[^"<>]*")*\s*\/>|<category(?:\s+[a-z]+="[^"<>]*")+\s*\/>)/y;
  const entry = /\s*<entry>/y;
  const startProperties = /\s*<content type="application\/xml">\s*<m:properties>/y;
  const property = /\s*<d:([A-Za-z0-9_]+)(?:\s+m:type="[\w.]+")?(?:\s+m:null="(true|false)")?\s*(?:\/>|>([^<&]*)<\/d:\1>)/y;
  const endEntry = /\s*<\/m:properties>\s*<\/content>\s*<\/entry>/y;
  if (!take(/\s*(?:<\?xml(?:\s+\w+="[^"<>]*")+\s*\?>\s*)?<feed/y)) throw invalid();
  const attributes = new Map<string, string>();
  const attribute = /\s+([\w:]+)="([^"<>]*)"/y;
  for (let match; (match = take(attribute));) {
    const [, name, value] = match;
    if (attributes.has(name)) throw invalid();
    attributes.set(name, value);
  }
  if (!take(/\s*>/y) ||
      attributes.get('xmlns:d') !== 'http://schemas.microsoft.com/ado/2007/08/dataservices' ||
      attributes.get('xmlns:m') !== 'http://schemas.microsoft.com/ado/2007/08/dataservices/metadata' ||
      attributes.get('xmlns') !== 'http://www.w3.org/2005/Atom') throw invalid();
  while (take(metadata)) { /* Skip Atom metadata. */ }

  const byDate = new Map<string, number[]>();
  while (take(entry)) {
    while (take(metadata)) { /* Skip Atom metadata. */ }
    if (!take(startProperties)) throw invalid();
    const fields = new Map<string, string | undefined>();
    for (let field; (field = take(property));) {
      const [, name, isNull, value] = field;
      if (fields.has(name)) throw Error(`Duplicate Treasury ${kind} XML field: ${name}`);
      fields.set(name, isNull === 'true' ? undefined : value?.trim());
    }
    if (!take(endEntry)) throw invalid();

    const dateTime = fields.get('NEW_DATE');
    if (!dateTime?.endsWith('T00:00:00')) throw Error(`Invalid Treasury ${kind} XML NEW_DATE: ${dateTime ?? 'missing'}`);
    const date = dateTime.slice(0, -'T00:00:00'.length);
    checkDate(date, year, kind);
    if (byDate.has(date)) throw Error(`Duplicate Treasury ${kind} date: ${date}`);
    byDate.set(date, treasuryFields[kind].map(({ xml: name }) => {
      const value = fields.get(name);
      if (value === undefined) throw Error(`Missing Treasury ${kind} XML field ${name}: ${date}`);
      return treasuryYieldBp(value, kind, date);
    }));
  }
  if (!take(/\s*<\/feed>\s*/y) || offset !== xml.length) throw invalid();
  return byDate;
}

function sameDates(left: ReadonlyMap<string, unknown>, right: ReadonlyMap<string, unknown>, label: string) {
  for (const date of left.keys()) {
    if (!right.has(date)) throw Error(`Treasury ${label} date mismatch: ${date}`);
  }
  for (const date of right.keys()) {
    if (!left.has(date)) throw Error(`Treasury ${label} date mismatch: ${date}`);
  }
}

export async function treasuryEdition(load: (url: string) => Promise<Uint8Array>, asOf: string) {
  const finalYear = Number(asOf.slice(0, 4));
  if (!validDate(asOf) || finalYear < firstYear) throw Error(`Invalid Treasury cutoff: ${asOf}`);

  async function annual(kind: TreasuryKind, year: number) {
    const tdr = `field_tdr_date_value=${year}`;
    const [csv, xml] = await Promise.all([
      load(`${source}/daily-treasury-rates.csv/${year}/all?type=${series[kind]}&${tdr}&page&_format=csv`),
      load(`${source}/pages/xml?data=${series[kind]}&${tdr}`)
    ]);
    const published = readTreasuryCsv(decoder.decode(csv), kind);
    for (const date of published.keys()) checkDate(date, year, kind);
    const control = readXml(decoder.decode(xml), kind, year);
    sameDates(published, control, `${kind} CSV/XML`);
    for (const [date, bp] of published) {
      const check = control.get(date)!;
      const mismatch = bp.findIndex((value, i) => value !== check[i]);
      if (mismatch !== -1) {
        const field = treasuryFields[kind][mismatch].xml;
        throw Error(`Treasury ${kind} CSV/XML value mismatch (${field}): ${date}`);
      }
    }
    return published;
  }

  const data: TreasuryData = { curves: [], realCurves: [] };
  for (let year = firstYear; year <= finalYear; ++year) {
    const [nominal, real] = await Promise.all([annual('nominal', year), annual('real', year)]);
    sameDates(nominal, real, 'nominal/real');
    if (!nominal.size) throw Error(`No Treasury sessions for ${year}`);
    for (const date of [...nominal.keys()].sort()) {
      if (date > asOf) break;
      data.curves.push({ date, bp: nominal.get(date)! });
      data.realCurves.push(alignTreasuryRealBp(real.get(date)!));
    }
  }
  const through = data.curves.at(-1)?.date;
  if (!through) throw Error(`No Treasury sessions through ${asOf}`);
  return { through, data: JSON.stringify(data) };
}
