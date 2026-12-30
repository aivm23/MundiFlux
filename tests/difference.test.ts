import { hash } from 'node:crypto';
import { unzipSync, zipSync } from 'fflate';
import { expect, it } from 'vitest';
import { packDaily, restoreDaily, restoreEdition } from '../scripts/difference.ts';

const historical = '_app/immutable/assets/history.zip';
const script = '_app/immutable/chunks/site.js';
const added = '_app/immutable/assets/today.zip';
const files = (entries: [string, string][]) => new Map(entries.map(([name, text]) => [name, Buffer.from(text)]));
const sha = (bytes: Uint8Array) => hash('sha256', bytes);
const inventory = (map: Map<string, Buffer>) => [...map].map(([name, bytes]) => `${sha(bytes)}  build/${name}\n`).join('');
const mtime = new Date(2000, 0, 1);
const zip = (entries: Record<string, Uint8Array>) => zipSync(entries, { mtime, level: 0 });
const baseFiles = files([[historical, 'original BCE'], [script, 'software'], ['index.html', 'base'], ['obsolete.html', 'obsolete']]);
const baseEntries = {
  ...Object.fromEntries([...baseFiles].map(([name, bytes]) => [`build/${name}`, bytes])),
  SHA256SUMS: Buffer.from(inventory(baseFiles)), 'private/build.json': Buffer.from('metadata')
};
const base = zipSync(baseEntries, { mtime });
const day = files([[added, 'first session'], ['index.html', 'first day'], [script, 'software'], [historical, 'original BCE']]);
const deltaEntries = {
  ['build/' + added]: day.get(added)!,
  'build/index.html': day.get('index.html')!,
  SHA256SUMS: Buffer.from(inventory(day)), 'BASE.sha256': Buffer.from(`${sha(base)}\n`)
};

it('stores only added and changed files plus the full inventory and exact base binding', () => {
  const sums = inventory(day);
  const archive = packDaily(new Map([...day].reverse()), sums, base);
  const entries = unzipSync(archive);
  expect(Object.fromEntries(Object.entries(entries).map(([name, bytes]) => [name, Buffer.from(bytes)]))).toEqual(deltaEntries);
  expect(packDaily(day, sums, base)).toEqual(archive);
  expect([...restoreDaily(archive, base)]).toEqual([...day]);
});

it('restores a later day from the fixed software base without any prior day', () => {
  const later = files([...day].map(([name, bytes]) => [name, name === added ? 'second session' : bytes.toString()]));
  const first = packDaily(day, inventory(day), base);
  const second = packDaily(later, inventory(later), base);
  expect(Buffer.from(unzipSync(second)['build/index.html']).toString()).toBe('first day');
  expect([...restoreDaily(second, base)]).toEqual([...later]);
  expect(() => restoreDaily(second, first)).toThrow('No coincide la base del respaldo diario.');
  expect(() => packDaily(later, inventory(later), first)).toThrow('La base no es un respaldo completo.');
});

it('requires the original base ZIP even if its replacement builds exactly the same site', () => {
  const repacked = zip({ ...baseEntries, 'private/build.json': Buffer.from('different metadata') });
  expect(() => restoreDaily(zip(deltaEntries), repacked)).toThrow('No coincide la base del respaldo diario.');
});

it('verifies every base file, even one removed from the daily inventory', () => {
  const corrupt = zip({ ...baseEntries, 'build/obsolete.html': Buffer.from('damaged') });
  const bound = zip({ ...deltaEntries, 'BASE.sha256': Buffer.from(`${sha(corrupt)}\n`) });
  expect(() => packDaily(day, inventory(day), corrupt)).toThrow('No coincide la huella: obsolete.html.');
  expect(() => restoreDaily(bound, corrupt)).toThrow('No coincide la huella: obsolete.html.');
});

it('rejects missing, corrupted and unlisted delta content, without falling back on a corrupt update', () => {
  const absent = { ...deltaEntries };
  Reflect.deleteProperty(absent, 'build/index.html');
  expect(() => restoreDaily(zip(absent), base)).toThrow('No coincide la huella: index.html.');
  expect(() => restoreDaily(zip({ ...deltaEntries, 'build/index.html': baseFiles.get('index.html')! }), base))
    .toThrow('No coincide la huella: index.html.');
  expect(() => restoreDaily(zip({ ...deltaEntries, 'build/obsolete.html': baseFiles.get('obsolete.html')! }), base))
    .toThrow('Entrada inesperada: build/obsolete.html.');
  expect(() => restoreDaily(zip({ ...deltaEntries, ['build/' + script]: baseFiles.get(script)! }), base))
    .toThrow(`Entrada sin cambios: build/${script}.`);
  expect(() => restoreDaily(zip(deltaEntries).subarray(0, -1), base)).toThrow('ZIP de respaldo no válido.');
});

it('rejects unsafe and duplicate inventory paths or inconsistent caller content', () => {
  const sums = inventory(day);
  const duplicate = sums + sums.split('\n')[0] + '\n';
  const unsafe = sums.replace(`build/${added}`, 'build/../today.zip');
  const conflicting = sums.replace(`build/${added}`, 'build/index.html/today.zip');
  for (const text of [duplicate, unsafe, conflicting, sums.trimEnd()]) {
    expect(() => packDaily(day, text, base)).toThrow('Inventario SHA256SUMS no válido.');
    expect(() => restoreDaily(zip({ ...deltaEntries, SHA256SUMS: Buffer.from(text) }), base))
      .toThrow('Inventario SHA256SUMS no válido.');
  }
  expect(() => packDaily(day, sums.replace(sha(day.get(added)!), '0'.repeat(64)), base))
    .toThrow(`No coincide la huella: ${added}.`);
  expect(() => packDaily(new Map([...day, ['extra', Buffer.alloc(0)]]), sums, base))
    .toThrow('Entrada inesperada: build/extra.');
});

it('rejects unsafe or duplicated ZIP paths and disagreement between ZIP headers', () => {
  const content = day.get('index.html')!;
  const unsafe = zip({ ...deltaEntries, 'build/../index.html': content });
  expect(() => restoreDaily(unsafe, base)).toThrow('ZIP de respaldo no válido.');
  const duplicate = Buffer.from(zip({ ...deltaEntries, 'build/alias.html': content }));
  const alias = 'build/alias.html';
  let index = duplicate.indexOf(alias);
  duplicate.write('build/index.html', index);
  expect(() => restoreDaily(duplicate, base)).toThrow('ZIP de respaldo no válido.');
  index = duplicate.indexOf(alias);
  duplicate.write('build/index.html', index);
  expect(() => restoreDaily(duplicate, base)).toThrow('ZIP de respaldo no válido.');
});

it('rejects tampering with ZIP checksums even when the inventory still matches', () => {
  const archive = Buffer.from(zip(deltaEntries));
  archive[14] ^= 1;
  const central = archive.readUInt32LE(archive.length - 6);
  archive[central + 16] ^= 1;
  expect(() => restoreDaily(archive, base)).toThrow('ZIP de respaldo no válido.');
});

const marketsName = 'markets.json';
const firstMarkets = Buffer.from([0, 0xff, 42]);
const nextMarkets = Buffer.from([0, 0xfe, 42]);
const mixedEntries = { ...baseEntries, 'MF11.json': Buffer.from('{}'), [marketsName]: firstMarkets };
const mixedBase = zip(mixedEntries);
const mixedDelta = { ...deltaEntries, 'BASE.sha256': Buffer.from(`${sha(mixedBase)}\n`) };

it('restores the full software ZIP without exposing metadata or private bytes in the public map', () => {
  expect(restoreEdition(mixedBase)).toStrictEqual({ files: baseFiles, markets: firstMarkets });
  expect(restoreEdition(base)).toStrictEqual({ files: baseFiles });
  expect(restoreEdition(zip({ ...baseEntries, 'MF11.json': Buffer.from('{}') }))).toStrictEqual({ files: baseFiles });
  expect(restoreEdition(zip(deltaEntries), base)).toStrictEqual({ files: day });
  expect(() => restoreEdition(zip(mixedDelta))).toThrow('La base no es un respaldo completo.');
  expect(() => restoreEdition(mixedBase, mixedBase)).toThrow('No coincide la base del respaldo diario.');
  // Exercise the runtime guard even when called by an untyped client.
  expect(() => Reflect.apply(restoreDaily, null, [mixedBase])).toThrow('No coincide la base del respaldo diario.');
});

it('stores changed private bytes separately and restores another day without overwriting the base', () => {
  const archive = packDaily(day, inventory(day), mixedBase, nextMarkets);
  const stored = unzipSync(archive);
  expect(Object.fromEntries(Object.entries(stored).map(([name, bytes]) => [name, Buffer.from(bytes)])))
    .toEqual({ ...mixedDelta, [marketsName]: nextMarkets });
  expect(restoreEdition(archive, mixedBase)).toStrictEqual({ files: day, markets: nextMarkets });
  expect(restoreDaily(archive, mixedBase)).toStrictEqual(day);

  const unchanged = packDaily(day, inventory(day), mixedBase, firstMarkets);
  expect(Object.fromEntries(Object.entries(unzipSync(unchanged)).map(([name, bytes]) => [name, Buffer.from(bytes)])))
    .toEqual(mixedDelta);
  expect(restoreEdition(unchanged, mixedBase)).toStrictEqual({ files: day, markets: firstMarkets });
  expect(restoreEdition(mixedBase)).toStrictEqual({ files: baseFiles, markets: firstMarkets });
  expect(restoreEdition(archive, mixedBase)).toStrictEqual({ files: day, markets: nextMarkets });
});

it('keeps the three-argument public packer compatible with private base metadata', () => {
  const delta = packDaily(day, inventory(day), mixedBase);
  expect(delta).toEqual(zipSync(mixedDelta, { mtime }));
  expect(restoreDaily(delta, mixedBase)).toStrictEqual(day);
  expect(restoreEdition(delta, mixedBase)).toStrictEqual({ files: day, markets: firstMarkets });
});

it('restores a legacy public delta even if the sealed base has empty private metadata', () => {
  const empty = zip({ ...mixedEntries, [marketsName]: Buffer.alloc(0) });
  const bound = zip({ ...deltaEntries, 'BASE.sha256': Buffer.from(`${sha(empty)}\n`) });
  expect(restoreDaily(bound, empty)).toStrictEqual(day);
  expect(restoreDaily(packDaily(day, inventory(day), empty), empty)).toStrictEqual(day);
  expect(() => restoreDaily(bound, mixedBase)).toThrow('No coincide la base del respaldo diario.');
  expect(() => restoreEdition(bound, empty)).toThrow('Falta markets.json o está vacío.');
});

it('requires a nonempty current value and a full base for the four-argument edition packer', () => {
  const sums = inventory(day);
  expect(() => packDaily(day, sums, mixedBase, undefined)).toThrow('Falta markets.json o está vacío.');
  expect(() => packDaily(day, sums, mixedBase, Buffer.alloc(0))).toThrow('Falta markets.json o está vacío.');
  expect(() => packDaily(day, sums, base, nextMarkets)).toThrow('Entrada inesperada: markets.json.');
  expect(() => packDaily(day, sums, zip(mixedDelta), nextMarkets)).toThrow('La base no es un respaldo completo.');
  const empty = zip({ ...mixedEntries, [marketsName]: Buffer.alloc(0) });
  expect(() => packDaily(day, sums, empty, nextMarkets)).toThrow('Falta markets.json o está vacío.');
  expect(() => restoreEdition(empty)).toThrow('Falta markets.json o está vacío.');
});

it('rejects private injection, empty or redundant updates, and duplicate private members', () => {
  expect(() => restoreEdition(zip({ ...deltaEntries, [marketsName]: nextMarkets }), base))
    .toThrow('Entrada inesperada: markets.json.');
  expect(() => restoreEdition(zip({ ...mixedDelta, [marketsName]: Buffer.alloc(0) }), mixedBase))
    .toThrow('Falta markets.json o está vacío.');
  expect(() => restoreEdition(zip({ ...mixedDelta, [marketsName]: firstMarkets }), mixedBase))
    .toThrow('Entrada sin cambios: markets.json.');
  const alias = 'shadow_.json';
  for (const [entries, software] of [[mixedEntries, undefined], [mixedDelta, mixedBase]] as const) {
    const duplicate = Buffer.from(zip({ ...entries, [marketsName]: nextMarkets, [alias]: firstMarkets }));
    duplicate.write(marketsName, duplicate.indexOf(alias));
    duplicate.write(marketsName, duplicate.indexOf(alias));
    expect(() => restoreEdition(duplicate, software)).toThrow('ZIP de respaldo no válido.');
  }
});

it('checks private CRCs and exact base binding before trusting the public inventory', () => {
  const entries = { ...mixedDelta, [marketsName]: nextMarkets };
  const archive = Buffer.from(zip(entries));
  archive[archive.indexOf(marketsName) + marketsName.length] ^= 1;
  expect(() => restoreEdition(archive, mixedBase)).toThrow('ZIP de respaldo no válido.');
  const damagedBase = Buffer.from(mixedBase);
  damagedBase[damagedBase.indexOf(marketsName) + marketsName.length] ^= 1;
  expect(() => restoreEdition(damagedBase)).toThrow('ZIP de respaldo no válido.');
  const wrongBase = zip({ ...mixedEntries, [marketsName]: nextMarkets });
  const badInventory = zip({ ...entries, SHA256SUMS: Buffer.from('bad inventory') });
  expect(() => restoreEdition(badInventory, wrongBase)).toThrow('No coincide la base del respaldo diario.');
  const badBase = zip({ ...mixedEntries, 'build/obsolete.html': Buffer.from('damaged') });
  expect(() => restoreEdition(zip({ ...entries, SHA256SUMS: Buffer.from('bad inventory'),
    'BASE.sha256': Buffer.from(`${sha(badBase)}\n`) }), badBase)).toThrow('No coincide la huella: obsolete.html.');
  expect(() => restoreEdition(badBase)).toThrow('No coincide la huella: obsolete.html.');
  expect(() => restoreEdition(zip({ ...entries, 'build/index.html': Buffer.from('damaged') }), mixedBase))
    .toThrow('No coincide la huella: index.html.');
});
