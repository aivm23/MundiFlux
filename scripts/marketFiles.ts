import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { contracts, validNetGroups } from '../src/lib/currencyFuturesData.ts';
import { parseDollarCredit } from '../src/lib/dollarCreditData.ts';
import { isReferenceDate, joinEuroRates, type RateSnapshot } from '../src/lib/eurosystemData.ts';
import { alignTreasuryRealBp, maturityMonths, treasuryFields, type TreasuryData } from '../src/lib/treasuryData.ts';
import { reportCount } from './capital.ts';
import { marketKeys, type MarketEdition } from './markets.ts';

const invalid = 'Edición de Capital y Liquidez no válida.';
const month = /^\d{4}-(0[1-9]|1[0-2])$/;
const realTenors = alignTreasuryRealBp(treasuryFields.real.map(() => 0));

function requireValid(condition: unknown): asserts condition {
  if (!condition) throw Error(invalid);
}

function fields(row: object, expected: readonly string[]) {
  const keys = Object.keys(row);
  requireValid(keys.length === expected.length && keys.every((key, i) => key === expected[i]));
}

function payload(data: string) {
  const parsed = JSON.parse(data);
  requireValid(JSON.stringify(parsed) === data);
  return parsed;
}

function dates(periods: string[], through: string) {
  requireValid(periods.at(-1) === through && periods.every((date, i) =>
    typeof date === 'string' && isReferenceDate(date) && (!i || date > periods[i - 1])));
}

// The ZIP digest authenticates bytes, not their suitability for a public JS module.
// Validate the projected schema, never accept a provider response in its place.
function validate(edition: MarketEdition) {
  fields(edition, marketKeys);
  for (const key of marketKeys) {
    const block = edition[key];
    fields(block, ['through', 'data', 'accessed']);
    const { through, data, accessed } = block;
    requireValid(typeof through === 'string' && typeof data === 'string' && typeof accessed === 'string' && isReferenceDate(accessed));
    if (key === 'credit') {
      parseDollarCredit(data, through);
      const end = ['03-31', '06-30', '09-30', '12-31'][Number(through.at(-1)) - 1];
      requireValid(`${through.slice(0, 4)}-${end}` <= accessed);
    } else requireValid(through <= accessed);
  }

  const portfolio = payload(edition.portfolio.data);
  requireValid(Array.isArray(portfolio) && portfolio.at(-1)?.month === edition.portfolio.through);
  for (const [i, row] of portfolio.entries()) {
    fields(row, ['month', 'total', 'equity', 'debt']);
    requireValid(typeof row.month === 'string' && month.test(row.month) && (!i || row.month > portfolio[i - 1].month));
    for (const value of [row.total, row.equity, row.debt]) {
      fields(value, ['assetsTenths', 'liabilitiesTenths']);
      requireValid(Number.isSafeInteger(value.assetsTenths) && Number.isSafeInteger(value.liabilitiesTenths));
    }
  }

  const reports = payload(edition.futures.data);
  requireValid(Array.isArray(reports) && reports.length === reportCount * contracts.length);
  const cuts: string[] = [];
  for (const [i, row] of reports.entries()) {
    fields(row, ['date', 'currency', 'openInterest', 'groups']);
    if (i % contracts.length === 0) cuts.push(row.date);
    requireValid(row.date === cuts.at(-1) && row.currency === contracts[i % contracts.length].currency &&
      Number.isSafeInteger(row.openInterest) && row.openInterest >= 0 &&
      validNetGroups(row.groups, row.openInterest));
    for (const group of row.groups) fields(group, ['key', 'net']);
  }
  dates(cuts, edition.futures.through);

  const treasury: TreasuryData = payload(edition.treasury.data);
  fields(treasury, ['curves', 'realCurves']);
  const { curves, realCurves } = treasury;
  requireValid(Array.isArray(realCurves) && realCurves.length === curves.length);
  dates(curves.map(row => row.date), edition.treasury.through);
  for (const [i, row] of curves.entries()) {
    fields(row, ['date', 'bp']);
    requireValid(row.bp.length === maturityMonths.length && row.bp.every(Number.isSafeInteger));
    const real = realCurves[i];
    requireValid(real.length === maturityMonths.length && real.every((bp, j) =>
      realTenors[j] === null ? bp === null : Number.isSafeInteger(bp)));
  }

  const balances = payload(edition.balances.data);
  dates(balances.map((row: { date: string }) => row.date), edition.balances.through);
  for (const row of balances) {
    fields(row, ['date', 'currentAccounts', 'reserveRequirements', 'depositFacility', 'marginalLendingFacility', 'excessLiquidity']);
    requireValid(Object.values(row).slice(1).every(Number.isSafeInteger));
  }
  const rates: RateSnapshot = payload(edition.rates.data);
  fields(rates, ['depositFacility', 'estr']);
  for (const pairs of Object.values(rates)) {
    requireValid(pairs.length && pairs.every(pair => Array.isArray(pair) && pair.length === 2 &&
      pair.every(item => typeof item === 'string') && pair[0] <= edition.rates.through));
  }
  requireValid(rates.estr.at(-1)?.[0] === edition.rates.through);
  joinEuroRates(balances, rates, edition.rates.through);
}

export function decodeMarkets(bytes: Uint8Array): MarketEdition {
  try {
    const edition: MarketEdition = JSON.parse(Buffer.from(bytes).toString());
    requireValid(Buffer.from(JSON.stringify(edition)).equals(bytes));
    validate(edition);
    return edition;
  } catch {
    throw Error(invalid);
  }
}

function directory(root: string) {
  for (const path of ['.', 'src', 'src/lib']) requireValid(lstatSync(resolve(root, path)).isDirectory());
  return join(root, 'src/lib/markets');
}

// Only materialize in a fresh build tree. No aggregate file goes into static/.
export function writeMarketFiles(root: string, bytes: Uint8Array) {
  const edition = decodeMarkets(bytes);
  const dir = directory(root);
  mkdirSync(dir, { mode: 0o700 });
  for (const key of marketKeys) {
    writeFileSync(join(dir, `${key}.json`), JSON.stringify(edition[key]), { flag: 'wx', mode: 0o600 });
  }
}

export function readMarketFiles(root: string) {
  const dir = directory(root);
  requireValid(lstatSync(dir).isDirectory());
  const files = readdirSync(dir, { withFileTypes: true });
  requireValid(files.length === marketKeys.length && files.every(file => file.isFile()));
  const parts = marketKeys.map(key => {
    const name = `${key}.json`;
    requireValid(files.some(file => file.name === name));
    return `"${key}":${readFileSync(join(dir, name), 'utf8')}`;
  });
  const bytes = Buffer.from(`{${parts.join(',')}}`);
  decodeMarkets(bytes);
  return bytes;
}
