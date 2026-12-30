import { hash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { inflateSync, zipSync } from 'fflate';

const prefix = 'build/';
const marketsEntry = 'markets.json';
const sha = (bytes: Uint8Array) => hash('sha256', bytes);
const baseSeal = (base: Uint8Array) => Buffer.from(`${sha(base)}\n`);
const safePath = (name: string) => !/[\\:\x00-\x1f\x7f]/.test(name) &&
  name.split('/').every(part => part && part !== '.' && part !== '..');

// Read the flat ZIP format written by zipSync. Its unzipSync silently overwrites
// duplicate names and does not check CRCs or agreement between the two headers.
function readZip(archive: Uint8Array, include = (_name: string) => true) {
  const zip = Buffer.from(archive.buffer, archive.byteOffset, archive.byteLength);
  const u16 = (offset: number) => zip.readUInt16LE(offset);
  const u32 = (offset: number) => zip.readUInt32LE(offset);
  const invalid = () => Error('ZIP de respaldo no válido.');
  const end = zip.length - 22;
  if (end < 0 || u32(end) !== 0x06054b50 || u32(end + 4) || u16(end + 20) ||
      u16(end + 8) !== u16(end + 10)) throw invalid();
  const start = u32(end + 16);
  if (start + u32(end + 12) !== end) throw invalid();

  const names = new Set<string>();
  const entries = new Map<string, Buffer>();
  let central = start;
  let local = 0;
  for (let i = 0; i < u16(end + 10); i++) {
    if (central + 46 > end || u32(central) !== 0x02014b50 || u16(central + 34) ||
        u32(central + 42) !== local || local + 30 > start || u32(local) !== 0x04034b50 ||
        !zip.subarray(central + 8, central + 28).equals(zip.subarray(local + 6, local + 26))) throw invalid();
    const flags = u16(central + 8);
    const method = u16(central + 10);
    const length = u16(central + 28);
    const nameEnd = central + 46 + length;
    const next = nameEnd + u16(central + 30) + u16(central + 32);
    const data = local + 30 + length + u16(local + 28);
    const dataEnd = data + u32(central + 20);
    const rawName = zip.subarray(central + 46, nameEnd);
    const name = rawName.toString();
    if (flags & ~0x806 || (method !== 0 && method !== 8) || next > end || dataEnd > start ||
        u16(local + 26) !== length || !rawName.equals(zip.subarray(local + 30, local + 30 + length)) ||
        !rawName.equals(Buffer.from(name)) || !safePath(name) || names.has(name)) throw invalid();
    names.add(name);
    if (include(name)) {
      const compressed = zip.subarray(data, dataEnd);
      let bytes: Buffer;
      try { bytes = Buffer.from(method === 0 ? compressed : inflateSync(compressed)); }
      catch { throw invalid(); }
      if (bytes.length !== u32(central + 24) || crc32(bytes) !== u32(central + 16)) throw invalid();
      entries.set(name, bytes);
    }
    central = next;
    local = dataEnd;
  }
  if (central !== end || local !== start) throw invalid();
  return entries;
}

function inventory(bytes?: Buffer) {
  const bad = () => Error('Inventario SHA256SUMS no válido.');
  const text = bytes?.toString();
  if (text === undefined || !bytes?.equals(Buffer.from(text)) || (text && !text.endsWith('\n'))) throw bad();
  const sums = new Map<string, string>();
  for (const line of text.split('\n').slice(0, -1)) {
    const match = /^([a-f0-9]{64})  build\/(.+)$/.exec(line);
    if (!match || !safePath(match[2]) || sums.has(match[2])) throw bad();
    sums.set(match[2], match[1]);
  }
  for (const name of sums.keys()) {
    for (let slash = name.indexOf('/'); slash !== -1; slash = name.indexOf('/', slash + 1)) {
      if (sums.has(name.slice(0, slash))) throw bad();
    }
  }
  return sums;
}

function checked(name: string, digest: string, bytes?: Buffer) {
  if (!bytes || sha(bytes) !== digest) throw Error(`No coincide la huella: ${name}.`);
  return bytes;
}

function requireListed(path: string, sums: Map<string, string>) {
  if (!path.startsWith(prefix) || !sums.has(path.slice(prefix.length))) throw Error(`Entrada inesperada: ${path}.`);
}

function requireMarkets(markets?: Buffer) {
  if (!markets?.length) throw Error(`Falta ${marketsEntry} o está vacío.`);
  return markets;
}

function readBase(base: Uint8Array, includeMarkets = true): { files: Map<string, Buffer>; markets?: Buffer } {
  const entries = readZip(base, name =>
    name === 'SHA256SUMS' || name === 'BASE.sha256' || (includeMarkets && name === marketsEntry) || name.startsWith(prefix));
  if (entries.has('BASE.sha256')) throw Error('La base no es un respaldo completo.');
  const sums = inventory(entries.get('SHA256SUMS'));
  const markets = entries.get(marketsEntry);
  entries.delete('SHA256SUMS');
  entries.delete(marketsEntry);
  for (const path of entries.keys()) requireListed(path, sums);
  const files = new Map([...sums].map(([name, digest]) => [name, checked(name, digest, entries.get(prefix + name))]));
  return markets ? { files, markets: requireMarkets(markets) } : { files };
}

export function packDaily(files: Map<string, Buffer>, sums: string, base: Uint8Array, markets?: Buffer): Uint8Array {
  // Legacy callers pack only public files. The edition publisher always supplies
  // a fourth argument, even when its current projection is missing.
  const original = readBase(base, arguments.length > 3);
  const seal = Buffer.from(sums);
  const listed = inventory(seal);
  for (const name of files.keys()) requireListed(prefix + name, listed);
  const changed: [string, Buffer][] = [];
  for (const [name, digest] of listed) {
    const bytes = checked(name, digest, files.get(name));
    if (!original.files.get(name)?.equals(bytes)) changed.push([prefix + name, bytes]);
  }
  if (original.markets) {
    const current = requireMarkets(markets);
    if (!original.markets.equals(current)) changed.push([marketsEntry, current]);
  } else if (markets) {
    throw Error(`Entrada inesperada: ${marketsEntry}.`);
  }
  return zipSync({ ...Object.fromEntries(changed), SHA256SUMS: seal, 'BASE.sha256': baseSeal(base) },
    { mtime: new Date(2000, 0, 1) });
}

export function restoreEdition(archive: Uint8Array, base?: Uint8Array): { files: Map<string, Buffer>; markets?: Buffer } {
  return base === undefined ? readBase(archive) : restoreDelta(archive, base, true);
}

function restoreDelta(archive: Uint8Array, base: Uint8Array, includeMarkets: boolean) {
  const delta = readZip(archive);
  if (!delta.get('BASE.sha256')?.equals(baseSeal(base))) throw Error('No coincide la base del respaldo diario.');
  // A private update always needs a valid private base, even for public-only reads.
  const original = readBase(base, includeMarkets || delta.has(marketsEntry));
  const sums = inventory(delta.get('SHA256SUMS'));
  const changedMarkets = delta.get(marketsEntry);
  delta.delete('BASE.sha256');
  delta.delete('SHA256SUMS');
  if (original.markets) delta.delete(marketsEntry);
  for (const path of delta.keys()) requireListed(path, sums);
  const files = new Map([...sums].map(([name, digest]) => {
    const path = prefix + name;
    const change = delta.get(path);
    const previous = original.files.get(name);
    const bytes = checked(name, digest, change ?? previous);
    if (change && previous?.equals(change)) throw Error(`Entrada sin cambios: ${path}.`);
    return [name, bytes];
  }));
  if (changedMarkets) {
    requireMarkets(changedMarkets);
    if (original.markets?.equals(changedMarkets)) throw Error(`Entrada sin cambios: ${marketsEntry}.`);
  }
  const markets = changedMarkets ?? original.markets;
  return markets ? { files, markets } : { files };
}

export function restoreDaily(archive: Uint8Array, base: Uint8Array): Map<string, Buffer> {
  if (base === undefined) throw Error('No coincide la base del respaldo diario.');
  return restoreDelta(archive, base, false).files;
}
