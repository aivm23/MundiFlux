// CFTC TFF – Futures Only (gpe5-46if). Group nets are MundiFlux calculations.
export const futuresSource = 'https://publicreporting.cftc.gov/d/gpe5-46if';
export const contracts = [
  { currency: 'EUR', code: '099741', market: 'EURO FX' },
  { currency: 'GBP', code: '096742', market: 'BRITISH POUND' },
  { currency: 'CHF', code: '092741', market: 'SWISS FRANC' },
  { currency: 'JPY', code: '097741', market: 'JAPANESE YEN' },
  { currency: 'AUD', code: '232741', market: 'AUSTRALIAN DOLLAR' },
  { currency: 'NZD', code: '112741', market: 'NZ DOLLAR' },
  { currency: 'CAD', code: '090741', market: 'CANADIAN DOLLAR' }
] as const;
export type FuturesCurrency = (typeof contracts)[number]['currency'];

const reportableKeys = ['dealer', 'assetManager', 'leveragedFunds', 'otherReportables'] as const;
const groupKeys = [...reportableKeys, 'nonReportables'] as const;
type NetGroup = { key: (typeof groupKeys)[number]; net: number };
type NetObservation = { code: string; date: string; openInterest: number; groups: NetGroup[] };
type Group = NetGroup & { long: number; short: number; spread: number };
type Observation = Omit<NetObservation, 'groups'> & { groups: Group[] };

export const futuresFields = [
  'id', 'market_and_exchange_names', 'report_date_as_yyyy_mm_dd', 'cftc_contract_market_code', 'open_interest_all',
  'dealer_positions_long_all', 'dealer_positions_short_all', 'dealer_positions_spread_all',
  'asset_mgr_positions_long', 'asset_mgr_positions_short', 'asset_mgr_positions_spread',
  'lev_money_positions_long', 'lev_money_positions_short', 'lev_money_positions_spread',
  'other_rept_positions_long', 'other_rept_positions_short', 'other_rept_positions_spread',
  'tot_rept_positions_long_all', 'tot_rept_positions_short',
  'nonrept_positions_long_all', 'nonrept_positions_short_all', 'futonly_or_combined'
];

export function readCurrencyFutures(csv: string) {
  const [columns, ...lines] = csv.trimEnd().split(/\r?\n/);
  if (columns !== futuresFields.map(name => `"${name}"`).join(',')) throw Error('Unexpected TFF CSV header');
  if (!lines.length) throw Error('No TFF observations');
  const cuts = new Map<string, Map<FuturesCurrency, Observation>>();
  for (const line of lines) {
    // This projection is fully quoted; none of its fields contain literal quotes or newlines.
    const fields = line.slice(1, -1).split('","');
    if (!/^"[^"]*"(?:,"[^"]*")*$/.test(line) || fields.length !== futuresFields.length) {
      throw Error('Unexpected TFF CSV row');
    }
    const [id, market, timestamp, code] = fields;
    const contract = contracts.find(item => item.code === code);
    const date = timestamp.slice(0, 10);
    const parsed = new Date(`${date}T00:00:00.000Z`);
    if (!contract || market !== `${contract.market} - CHICAGO MERCANTILE EXCHANGE` || fields.at(-1) !== 'FutOnly' ||
      Number.isNaN(parsed.valueOf()) || parsed.toISOString() !== `${timestamp}Z` ||
      id !== `${date.slice(2).replaceAll('-', '')}${code}F`) {
      throw Error(`Unexpected TFF observation: ${id}`);
    }
    const cut = cuts.get(date) ?? new Map<FuturesCurrency, Observation>();
    if (cut.has(contract.currency)) throw Error(`Duplicate TFF observation: ${id}`);

    const counts = fields.slice(4, -1).map(value => {
      const count = Number(value);
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(count)) throw Error(`Invalid TFF position: ${id}`);
      return count;
    });
    const group = (key: Group['key'], long: number, short: number, spread: number): Group =>
      ({ key, long, short, spread, net: long - short });
    const groups = reportableKeys.map((key, i) => group(key, counts[i * 3 + 1], counts[i * 3 + 2], counts[i * 3 + 3]));
    const openInterest = counts[0];
    const [reportedLong, reportedShort, nonReportedLong, nonReportedShort] = counts.slice(13);
    if (groups.reduce((total, { long, spread }) => total + long + spread, 0) !== reportedLong ||
      groups.reduce((total, { short, spread }) => total + short + spread, 0) !== reportedShort ||
      reportedLong + nonReportedLong !== openInterest || reportedShort + nonReportedShort !== openInterest) {
      throw Error(`Unreconciled TFF positions: ${id}`);
    }
    groups.push(group('nonReportables', nonReportedLong, nonReportedShort, 0));
    cut.set(contract.currency, { code, date, openInterest, groups });
    cuts.set(date, cut);
  }
  for (const [date, cut] of cuts) {
    if (cut.size !== contracts.length) throw Error(`Incomplete TFF report date: ${date}`);
  }
  return {
    dates: [...cuts.keys()].sort(),
    at: (currency: FuturesCurrency, date: string) => cuts.get(date)?.get(currency)
  };
}

// The net positions must balance and cannot require more contracts than exist.
export function validNetGroups(groups: NetGroup[], openInterest: number) {
  if (!Array.isArray(groups) || groups.length !== groupKeys.length) return false;
  let minimumLong = 0, minimumShort = 0;
  for (const [i, group] of groups.entries()) {
    if (group?.key !== groupKeys[i] || !Number.isSafeInteger(group.net)) return false;
    if (group.net > 0) minimumLong += group.net;
    else minimumShort -= group.net;
  }
  return minimumLong === minimumShort && minimumLong <= openInterest;
}

function isReportDate(date: unknown) {
  if (typeof date !== 'string') return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString() === `${date}T00:00:00.000Z`;
}

export function readFuturesProjection({ through, accessed, data }: { through: string; accessed: string; data: string }) {
  if (!isReportDate(through) || !isReportDate(accessed) || through > accessed) {
    throw Error('Invalid TFF projection dates');
  }
  const observations: (Omit<NetObservation, 'code'> & { currency: FuturesCurrency })[] = JSON.parse(data);
  if (!Array.isArray(observations) || !observations.length) throw Error('Empty TFF projection');
  const cuts = new Map<string, Map<FuturesCurrency, NetObservation>>();
  for (const row of observations) {
    const contract = contracts.find(({ currency }) => currency === row?.currency);
    if (!contract || !isReportDate(row.date) || !Number.isSafeInteger(row.openInterest) || row.openInterest < 0) {
      throw Error('Invalid TFF projection observation');
    }
    const { currency, date, openInterest, groups } = row;
    if (!validNetGroups(groups, openInterest)) throw Error('Invalid TFF projection groups');
    const cut = cuts.get(date) ?? new Map<FuturesCurrency, NetObservation>();
    if (cut.has(currency)) throw Error('Duplicate TFF projection observation');
    cut.set(currency, { code: contract.code, date, openInterest, groups: groups.map(({ key, net }) => ({ key, net })) });
    cuts.set(date, cut);
  }
  for (const cut of cuts.values()) {
    if (cut.size !== contracts.length) throw Error('Incomplete TFF projection');
  }
  const dates = [...cuts.keys()].sort();
  if (dates.at(-1) !== through) throw Error('Unexpected TFF projection latest report');
  return { through, accessed, dates, at: (currency: FuturesCurrency, date: string) => cuts.get(date)?.get(currency) };
}

export function netPositions<Report extends NetObservation>(primary: Report, comparison?: Report) {
  const sameContract = comparison?.code === primary.code && comparison.date !== primary.date;
  const [earlier, later] = !sameContract ? [primary, undefined] :
    comparison.date < primary.date ? [comparison, primary] : [primary, comparison];
  const share = (net: number, report: NetObservation) => report.openInterest === 0 ? null : net / report.openInterest;

  const rows = earlier.groups.map(({ key, net }, i) => {
    const start = { net, share: share(net, earlier) };
    if (!later) return { key, start };
    const endNet = later.groups[i].net;
    const end = { net: endNet, share: share(endNet, later) };
    const percentagePoints = start.share === null || end.share === null ? null : (end.share - start.share) * 100;
    return { key, start, end, change: { net: end.net - start.net, percentagePoints } };
  });
  return { earlier, later, rows };
}
