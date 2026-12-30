// Long-term US securities, from the foreign buyer's point of view. USD millions.
export const instruments = ['treas', 'agcy', 'corp', 'eqty'] as const;
export type Instrument = typeof instruments[number];

export function trade(purchases: number, sales: number) {
  return { purchases, sales, net: purchases - sales };
}

export function monthly(month: string, parts: Record<Instrument, ReturnType<typeof trade>>) {
  const sum = (field: 'purchases' | 'sales') => instruments.reduce((n, k) => n + parts[k][field], 0);
  return { month, ...parts, total: trade(sum('purchases'), sum('sales')) };
}

const grandTotal = { name: 'Grand Total', code: '99996' } as const;
const counterparties = [
  { country: 'JP', name: 'Japan', code: '42609' },
  { country: 'GB', name: 'United Kingdom', code: '13005' },
  { country: 'CA', name: 'Canada', code: '29998' },
  { country: 'CH', name: 'Switzerland', code: '12688' }
] as const;
type Selection = typeof grandTotal | typeof counterparties[number];

class TicSeriesError extends Error {}

function tableRows(text: string, table: 1 | 4, { name, code }: Selection) {
  const lines = text.split(/\r?\n/);
  const header = lines[8]?.split('\t');
  if (!lines[0].startsWith(`Table ${table}:`) || !lines.slice(1, 8).some(line => line.trim() === 'Millions of dollars')
    || header?.slice(0, 3).join('\t') !== 'country\tcountry_code\tdate' || new Set(header).size !== header.length) {
    throw new Error(`Unexpected TIC table ${table} format or units.`);
  }

  const rows = new Map<string, Record<string, string>>();
  for (const line of lines.slice(9)) {
    const cells = line.split('\t');
    const [country, countryCode, month] = cells;
    if (countryCode !== code) continue; // Use the published row, never sum overlapping geographies.
    if (country !== name || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || rows.has(month)) {
      throw new TicSeriesError(`Invalid or duplicate TIC ${code === grandTotal.code ? 'grand total' : name} in table ${table}.`);
    }
    // Table 1 also has positions before the expanded SLT transaction series.
    if (table === 1 && month < '2023-02') continue;
    rows.set(month, Object.fromEntries(header.map((name, i) => [name, cells[i]])));
  }
  return rows;
}

function amount(value: string) {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new TicSeriesError('Invalid TIC gross amount.');
  return Number(value);
}

export function readTic(transactions: string, positionsAndNetSales: string, selection: Selection = grandTotal) {
  const gross = tableRows(transactions, 4, selection);
  const control = tableRows(positionsAndNetSales, 1, selection);
  if (!gross.size || gross.size !== control.size) throw new TicSeriesError('Incomplete TIC series.');

  return [...gross.keys()].sort().map((month, i) => {
    const row = gross.get(month)!;
    const check = control.get(month);
    if (!check || month !== new Date(Date.UTC(2023, 1 + i)).toISOString().slice(0, 7)) {
      throw new TicSeriesError(`Expected consecutive TIC months from February 2023: ${month}.`);
    }
    const read = (key: Instrument | 'total') => {
      const prefix = `for_lt_${key}_`;
      const result = trade(amount(row[prefix + 'sale']), amount(row[prefix + 'pur']));
      if (String(result.net) !== check[prefix + 'net']) throw new TicSeriesError(`TIC net mismatch: ${month} ${key}.`);
      return result;
    };
    const result = monthly(month, { treas: read('treas'), agcy: read('agcy'), corp: read('corp'), eqty: read('eqty') });
    const total = read('total');
    if (total.purchases !== result.total.purchases || total.sales !== result.total.sales) {
      throw new TicSeriesError(`TIC breakdown mismatch: ${month}.`);
    }
    return result;
  });
}

export function readTicSelections(transactions: string, positionsAndNetSales: string) {
  const series = readTic(transactions, positionsAndNetSales);
  const available = counterparties.flatMap(selection => {
    try {
      const rows = readTic(transactions, positionsAndNetSales, selection);
      // Reconciled series start in February 2023 and are consecutive, so matching lengths align months.
      const withinAggregate = rows.length === series.length && rows.every((row, i) => instruments.every(key =>
        row[key].purchases <= series[i][key].purchases && row[key].sales <= series[i][key].sales));
      return withinAggregate ? [{ country: selection.country, series: rows }] : [];
    } catch (error) {
      if (!(error instanceof TicSeriesError)) throw error;
      return [];
    }
  });
  return { series, counterparties: available, unavailableCounterparties: available.length !== counterparties.length };
}
