import { hash } from 'node:crypto';
import { unzipSync, zipSync } from 'fflate';
import { expect, it } from 'vitest';
import { packDaily, restoreDaily } from '../scripts/difference.ts';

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
