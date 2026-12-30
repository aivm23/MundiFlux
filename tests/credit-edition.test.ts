import { strToU8, zipSync } from 'fflate';
import { expect, it, vi } from 'vitest';
import { creditEdition } from '../scripts/credit.ts';

const base = 'https://data.bis.org/static/bulk/WS_GLI_csv_';
const urls = [`${base}col.zip`, `${base}flat.zip`];
const cutoff = '2027-01-31';
const periods = ['2024-Q3', '2024-Q4', '2025-Q1', '2025-Q2', '2025-Q3', '2025-Q4',
  '2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4', '2027-Q1'];
const instruments = [['A', 'B'], ['B', 'G'], ['A', 'D']];
const dimensions = instruments.flatMap(([lender, instrument]) => ['USD', '771'].map(unit =>
  ['Q', 'USD', '3P', 'N', lender, 'I', instrument, unit]));
const header = ['TIME_PERIOD', ...dimensions.map(parts => parts.join('.'))].join(',');
const colHeader = "FREQ,Frequency,CURR_DENOM,Currency of denomination,BORROWERS_CTY,Borrowers' country,BORROWERS_SECTOR,Borrowers' sector,LENDERS_SECTOR,Lending sector,L_POS_TYPE,Position type,L_INSTR,Type of instruments,UNIT_MEASURE,Unit of measure,TITLE,UNIT_MULT,Unit Multiplier,DECIMALS,Decimals,COLLECTION,Collection Indicator,AVAILABILITY,Availability,Series";
const flatHeader = "STRUCTURE,STRUCTURE_ID,ACTION,FREQ:Frequency,CURR_DENOM:Currency of denomination,BORROWERS_CTY:Borrowers' country,BORROWERS_SECTOR:Borrowers' sector,LENDERS_SECTOR:Lending sector,L_POS_TYPE:Position type,L_INSTR:Type of instruments,UNIT_MEASURE:Unit of measure,TIME_PERIOD:Time period or range,OBS_VALUE:Observation Value,TITLE:Title,UNIT_MULT:Unit Multiplier,DECIMALS:Decimals,COLLECTION:Collection Indicator,AVAILABILITY:Availability,OBS_STATUS:Observation Status,OBS_PRE_BREAK:Pre-Break Observation,OBS_CONF:Observation confidentiality";
const values = (period: number) => [`${100 + period}.001`, '-1.200', `${40 + period}.00`, '4', '60.000', '9.123'];
const line = (cells: string[]) => cells.map(cell => /[,"\r\n]/.test(cell)
  ? `"${cell.replaceAll('"', '""')}"` : cell).join(',');

function release(sparse = true, future = true) {
  const col = [[colHeader, ...periods].join(',')];
  const flat = [flatHeader];
  const labels = ['Quarterly', 'US dollar', 'Outside the US', 'Non-banks, total', 'Lending "sector"',
    'Cross-border & Local in FCY', 'Instrument', 'Unit'];
  for (const [index, key] of [...dimensions, ['Q', 'USD', 'RU', 'N', 'A', 'I', 'B', 'USD']].entries()) {
    const multiplier = key[7] === 'USD' ? '6' : '0';
    const unit = multiplier === '6' ? 'Millions' : 'Units';
    const title = 'Series, with "quoted"\ntext';
    const cells = periods.map((_, p) => p === 9 || (!future && p === 10) || (sparse && p === 0 && index === 0)
      ? '' : values(p)[index % 6]);
    col.push(line([...key.flatMap((code, n) => [code, labels[n]]), title, multiplier, unit, '2', 'Two', '', '',
      'A', 'All users', key.join(':'), ...cells]));
    for (const [p, quarter] of periods.entries()) {
      if (!cells[p] && !(p === 9 && index === 1)) continue;
      flat.push(line(['dataflow', 'BIS:WS_GLI(1.0): Global liquidity indicators', 'I',
        ...key.map((code, n) => `${code}: ${labels[n]}`), quarter, cells[p], title, `${multiplier}: ${unit}`,
        '2: Two', '', 'A: All users', 'A: Normal value', '', 'F: Free']));
    }
  }
  return { col, flat };
}

function zip(projection: 'col' | 'flat', data: string[]) {
  return zipSync({ [`WS_GLI_csv_${projection}.csv`]: strToU8(data.join('\r\n') + '\r\n') });
}

// Reproduce the official ZIP's signed data descriptor rather than using only zipSync's local sizes.
function descriptor(archive: Uint8Array) {
  const original = Buffer.from(archive);
  const end = original.length - 22;
  const central = original.readUInt32LE(end + 16);
  const footer = Buffer.alloc(16);
  footer.writeUInt32LE(0x08074b50);
  original.copy(footer, 4, central + 16, central + 28);
  original.fill(0, 14, 26);
  original.writeUInt16LE(original.readUInt16LE(6) | 8, 6);
  original.writeUInt16LE(original.readUInt16LE(central + 8) | 8, central + 8);
  original.writeUInt32LE(central + footer.length, end + 16);
  return Buffer.concat([original.subarray(0, central), footer, original.subarray(central)]);
}

async function edition(input = release(), asOf = cutoff, archives = [zip('col', input.col), zip('flat', input.flat)]) {
  const calls: string[] = [];
  const output = await creditEdition(async url => {
    calls.push(url);
    if (!urls.includes(url)) throw Error(`Unexpected source: ${url}`);
    return archives[urls.indexOf(url)];
  }, asOf);
  return { ...output, calls };
}

it('reads exactly the official projections and preserves their eight-quarter cut, precision and independent figures', async () => {
  const input = release();
  const expected = [header, ...periods.slice(1, 9).map((quarter, i) => [quarter, ...values(i + 1)].join(','))].join('\n');
  const result = await edition(input, cutoff, [descriptor(zip('col', input.col)), descriptor(zip('flat', input.flat))]);
  expect(result).toEqual({ through: '2026-Q3', data: `${expected}\n`, calls: urls });
  expect(result.data).not.toContain('2026-Q4');
  expect(result.data).not.toContain('2027-Q1');
});

it('reads an advancing local projection and rejects other complete cuts', async () => {
  const { through, data } = await edition();
  vi.doMock('../src/lib/markets/credit.json', () => ({ default: { through, data, accessed: cutoff } }));
  try {
    const { dollarCredit, dollarCreditAccessed, parseDollarCredit } = await import('../src/lib/dollarCredit.ts');
    const expected = periods.slice(1, 9).map((quarter, i) => ({
      quarter,
      total: { usdMillions: 101.001 + i, adjustedYearOnYear: -1.2 },
      bankLoans: { usdMillions: 41 + i, adjustedYearOnYear: 4 },
      debtSecurities: { usdMillions: 60, adjustedYearOnYear: 9.123 }
    }));
    expect(dollarCredit).toEqual(expected);
    expect(dollarCreditAccessed).toBe(cutoff);
    expect(parseDollarCredit(data)).toEqual(expected);

    const prior = await edition(release(false), '2026-09-29');
    expect(prior.through).toBe('2026-Q2');
    expect(() => parseDollarCredit(prior.data)).toThrow('Invalid BIS GLI quarter: 2024-Q3');
    const wrong = [header, ...periods.slice(2, 10).map((quarter, i) => [quarter, ...values(i + 2)].join(','))].join('\n');
    expect(() => parseDollarCredit(wrong)).toThrow('Invalid BIS GLI quarter: 2025-Q1');
  } finally {
    vi.doUnmock('../src/lib/markets/credit.json');
    vi.resetModules();
  }
});

it('uses the quarter close boundary and accepts a valid leap day', async () => {
  const before = await edition(release(false), '2026-09-29');
  expect(before).toMatchObject({ through: '2026-Q2' });
  const close = await edition(release(), '2026-09-30');
  expect(close).toMatchObject({ through: '2026-Q3' });
  expect(await edition(release(true, false), '2028-02-29')).toMatchObject({ through: '2026-Q3' });
});

it.each(['2027-02-29', '2026-9-30', '2026-09-31'])('rejects invalid asOf %s', async asOf => {
  await expect(edition(release(), asOf)).rejects.toThrow('Invalid BIS GLI asOf date');
});

it('rejects a partially reported newest quarter rather than falling back to an earlier edition', async () => {
  const input = release();
  input.col[1] = input.col[1].replace(/,108\.001,/, ',,');
  input.flat = input.flat.filter(row => !row.includes('2026-Q3,108.001,'));
  await expect(edition(input)).rejects.toThrow('Incomplete BIS GLI quarter: 2026-Q3');
});

it('rejects the newest quarter when absent from just one projection', async () => {
  const input = release();
  input.flat = input.flat.filter(row => !row.includes(',2026-Q3,'));
  await expect(edition(input)).rejects.toThrow('Incomplete BIS GLI quarter: 2026-Q3');
});

it('rejects a gap in the observed eight quarters instead of filling or skipping it', async () => {
  const input = release();
  input.flat = input.flat.filter(row => !row.includes(',2025-Q3,'));
  // The final cells are periods and observations, never comma-quoted metadata.
  input.col = input.col.map(row => row.split(',').filter((_, n, cells) => n !== cells.length - 7).join(','));
  await expect(edition(input)).rejects.toThrow('Incomplete BIS GLI quarter: 2025-Q3');
});

it('rejects inconsistent official values across the two projections', async () => {
  const input = release();
  input.flat = input.flat.map(row => row.replace('2026-Q3,108.001,', '2026-Q3,108.002,'));
  await expect(edition(input)).rejects.toThrow('Mismatched BIS GLI figure: 2026-Q3 Q.USD.3P.N.A.I.B.USD');
});

it('rejects duplicate target series and duplicate flat quarters, even when the figures agree', async () => {
  const colDuplicate = release();
  colDuplicate.col.push(colDuplicate.col[1]);
  await expect(edition(colDuplicate)).rejects.toThrow('Duplicate BIS GLI series: Q.USD.3P.N.A.I.B.USD');
  const flatDuplicate = release();
  flatDuplicate.flat.push(flatDuplicate.flat[1]);
  await expect(edition(flatDuplicate)).rejects.toThrow('Duplicate BIS GLI figure: 2024-Q4 Q.USD.3P.N.A.I.B.USD');
});

it('rejects malformed columns, rows and quarter labels', async () => {
  const missing = release();
  missing.flat[0] = missing.flat[0].replace('OBS_VALUE:Observation Value', 'VALUE:Observation Value');
  await expect(edition(missing)).rejects.toThrow('Unexpected BIS GLI flat columns');
  const duplicate = release();
  duplicate.col[0] = duplicate.col[0].replace('2026-Q4', '2026-Q3');
  await expect(edition(duplicate)).rejects.toThrow('Unexpected BIS GLI col columns');
  const short = release();
  short.flat[1] = short.flat[1].slice(0, short.flat[1].lastIndexOf(','));
  await expect(edition(short)).rejects.toThrow('Invalid BIS GLI flat row');
  const period = release();
  period.flat[1] = period.flat[1].replace('2024-Q4', '2025-Q5');
  await expect(edition(period)).rejects.toThrow('Invalid BIS GLI quarter: 2025-Q5');
});

it('rejects wrong unit multipliers, inconsistent wide keys and over-precise figures', async () => {
  const colUnit = release();
  colUnit.col[1] = colUnit.col[1].replace(',6,Millions,', ',0,Units,');
  await expect(edition(colUnit)).rejects.toThrow('Invalid BIS GLI col unit');
  const flatUnit = release();
  flatUnit.flat[1] = flatUnit.flat[1].replace(',6: Millions,', ',0: Units,');
  await expect(edition(flatUnit)).rejects.toThrow('Invalid BIS GLI flat unit');
  const wideKey = release();
  wideKey.col[1] = wideKey.col[1].replace('Q:USD:3P:N:A:I:B:USD', 'Q:USD:RU:N:A:I:B:USD');
  await expect(edition(wideKey)).rejects.toThrow('Invalid BIS GLI col series');
  const precision = release();
  precision.col[1] = precision.col[1].replace('108.001', '108.0011');
  precision.flat = precision.flat.map(row => row.replace('108.001', '108.0011'));
  await expect(edition(precision)).rejects.toThrow('Invalid BIS GLI values for 2026-Q3');
});

it('rejects invalid, extra-member, corrupt and oversized ZIP archives', async () => {
  const input = release();
  const valid = zip('flat', input.flat);
  const corrupt = descriptor(zip('col', input.col));
  const central = corrupt.readUInt32LE(corrupt.length - 6);
  corrupt[central + 16] ^= 1;
  corrupt[central - 12] ^= 1;
  const truncated = zip('col', input.col).slice(0, -1);
  const expanded = Buffer.from(zip('col', input.col));
  const start = expanded.readUInt32LE(expanded.length - 6);
  expanded.writeUInt32LE(0x7fffffff, 22);
  expanded.writeUInt32LE(0x7fffffff, start + 24);
  const wrongName = zipSync({ 'other.csv': strToU8(input.col.join('\n')) });
  const extra = zipSync({ 'WS_GLI_csv_col.csv': strToU8(input.col.join('\n')), 'extra.csv': strToU8('x') });
  for (const invalid of [truncated, corrupt, expanded, wrongName, extra, new Uint8Array(8 * 1024 * 1024 + 1)]) {
    await expect(edition(input, cutoff, [invalid, valid])).rejects.toThrow('Invalid BIS GLI col ZIP');
  }
});
