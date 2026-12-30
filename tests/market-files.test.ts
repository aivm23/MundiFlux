import { afterEach, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { marketFixture } from './market-fixture.ts';
import { marketKeys, type MarketEdition } from '../scripts/markets.ts';
import { decodeMarkets, readMarketFiles, writeMarketFiles } from '../scripts/marketFiles.ts';

const invalid = 'Edición de Capital y Liquidez no válida.';
const encode = (value: unknown) => Buffer.from(JSON.stringify(value));
const roots: string[] = [];
function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'mundiflux-markets-'));
  roots.push(root);
  mkdirSync(join(root, 'src/lib'), { recursive: true });
  return root;
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

it('reproduces the canonical archive bytes from just the six private compilation inputs', () => {
  const root = workspace();
  const edition = marketFixture();
  const bytes = encode(edition);
  expect(decodeMarkets(bytes)).toStrictEqual(edition);
  writeMarketFiles(root, bytes);
  const dir = join(root, 'src/lib/markets');
  expect(readdirSync(dir).sort()).toEqual(marketKeys.map(key => key + '.json').sort());
  for (const key of marketKeys) expect(readFileSync(join(dir, key + '.json'))).toEqual(encode(edition[key]));
  expect(readMarketFiles(root)).toEqual(bytes);
  expect(existsSync(join(root, 'static'))).toBe(false);
  expect(() => writeMarketFiles(root, bytes)).toThrow();
  expect(readMarketFiles(root)).toEqual(bytes);
});

it.each<[string, (edition: MarketEdition) => void]>([
  ['missing cut', e => { Reflect.deleteProperty(e, 'portfolio'); }],
  ['unapproved source', e => { Object.assign(e, { tic: e.credit }); }],
  ['unapproved field', e => { Object.assign(e.futures, { raw: 'original' }); }],
  ['invalid access date', e => { e.credit.accessed = '2026-02-30'; }],
  ['quarter not yet closed', e => { e.credit.accessed = '2026-06-29'; }],
  ['unavailable month', e => { e.portfolio.accessed = '2026-09-30'; }],
  ['wrong cut', e => { e.balances.through = '2026-12-27'; }],
  ['invalid portfolio units', e => { e.portfolio.data = e.portfolio.data.replace('-10', '-10.5'); }],
  ['gross position in a net projection', e => { e.futures.data = e.futures.data.replace('"net"', '"long":23,"net"'); }],
  ['net positions requiring more longs than open interest', e => {
    const rows = JSON.parse(e.futures.data);
    [10, 10, -10, -10, 0].forEach((net, i) => { rows[0].groups[i].net = net; });
    e.futures.data = JSON.stringify(rows);
  }],
  ['incomplete report', e => { e.futures.data = JSON.stringify(JSON.parse(e.futures.data).slice(1)); }],
  ['unsupported real tenor', e => { e.treasury.data = e.treasury.data.replace('null', '0'); }],
  ['incomplete balances', e => { e.balances.data = e.balances.data.replace('"currentAccounts":1,', ''); }],
  ['rates with no balance session', e => { e.rates.through = '2026-12-24'; e.rates.data = e.rates.data.replace('12-28', '12-24'); }],
  ['non-chronological credit', e => { e.credit.data = e.credit.data.replace('2025-Q2', '2025-Q1'); }]
])('rejects %s before creating any compilation inputs', (_, damage) => {
  const root = workspace();
  const edition = marketFixture();
  damage(edition);
  expect(() => writeMarketFiles(root, encode(edition))).toThrow(invalid);
  expect(readdirSync(join(root, 'src/lib'))).toEqual([]);
});

it('rejects duplicate JSON keys and malformed or noncanonical private bytes', () => {
  const json = JSON.stringify(marketFixture());
  for (const text of ['{', json + '\n', '{"portfolio":null,' + json.slice(1)]) {
    expect(() => decodeMarkets(Buffer.from(text))).toThrow(invalid);
  }
});

it('rejects a symlinked build root before writing to its target', () => {
  const alias = join(workspace(), 'alias');
  const target = workspace();
  symlinkSync(target, alias, 'dir');
  expect(() => writeMarketFiles(alias, encode(marketFixture()))).toThrow(invalid);
  expect(readdirSync(join(target, 'src/lib'))).toEqual([]);
});

it('does not accept a link or an extra file as a compilation input', () => {
  const root = workspace();
  const dir = join(root, 'src/lib/markets');
  const bytes = encode(marketFixture());
  writeMarketFiles(root, bytes);
  writeFileSync(join(dir, 'extra.json'), '{}');
  expect(() => readMarketFiles(root)).toThrow(invalid);
  rmSync(join(dir, 'extra.json'));
  const file = join(dir, 'rates.json');
  writeFileSync(join(root, 'other.json'), readFileSync(file));
  rmSync(file);
  symlinkSync(join(root, 'other.json'), file);
  expect(() => readMarketFiles(root)).toThrow(invalid);
});
