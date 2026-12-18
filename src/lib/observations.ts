import { inflateSync } from 'fflate';
import type { Session } from './ecb.ts';
import { currencies, quoteDecimals, type Quotes } from './fx.ts';

const dailyLimit = 8192;
const recentLimit = 131_072;
const decoder = new TextDecoder('utf-8', { fatal: true });
const quotePattern = new RegExp(String.raw`^\d{1,8}(\.\d{1,${quoteDecimals}})?$`);
const months = 'January February March April May June July August September October November December'.split(' ');

function validDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false;
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date;
}

function readQuotes(entries: [string, string][]): Quotes {
  const quotes = { EUR: '1' } as Quotes;
  const seen = new Set(['EUR']);
  for (const [code, value] of entries) {
    if (!/^[A-Z]{3}$/.test(code) || seen.has(code) || !quotePattern.test(value) || Number(value) <= 0) {
      throw new Error('Cotización del BCE no válida o duplicada.');
    }
    seen.add(code);
    const member = currencies.find(currency => currency === code);
    if (member) quotes[member] = value;
  }
  if (currencies.some(code => !seen.has(code))) throw new Error('Cotizaciones del BCE incompletas.');
  return quotes;
}

function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; ++bit) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

function unpackDaily(bytes: Uint8Array) {
  const error = () => new Error('ZIP diario del BCE no válido.');
  if (bytes.length < 22 || bytes.length > dailyLimit) throw error();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);

  // Require one directory entry and the corresponding local record, with no hidden records.
  let end = bytes.length - 22;
  while (end >= 0 && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) --end;
  if (end < 0 || u32(end + 4) !== 0 || u16(end + 8) !== 1 || u16(end + 10) !== 1) throw error();
  const central = u32(end + 16);
  if (central < 30 || end - central < 46 || u32(end + 12) !== end - central ||
      u32(central) !== 0x02014b50 || u16(central + 34) !== 0 || u32(central + 42) !== 0 ||
      u32(0) !== 0x04034b50) throw error();

  const filename = 'eurofxref.csv';
  const nameLength = filename.length;
  const matchesName = (at: number) => decoder.decode(bytes.subarray(at, at + nameLength)) === filename;
  if (u16(26) !== nameLength || u16(central + 28) !== nameLength ||
      central + 46 + nameLength + u16(central + 30) + u16(central + 32) !== end ||
      !matchesName(30) || !matchesName(central + 46)) throw error();

  const flags = u16(central + 8), method = u16(central + 10);
  const crc = u32(central + 16), compressed = u32(central + 20), size = u32(central + 24);
  const start = 30 + nameLength + u16(28), after = start + compressed;
  if ((flags & ~0x080e) !== 0 || flags !== u16(6) || method !== u16(8) ||
      (method !== 0 && method !== 8) || !compressed || !size || size > dailyLimit || after > central) throw error();
  const matchesSizes = (at: number) => u32(at) === crc && u32(at + 4) === compressed && u32(at + 8) === size;
  if (flags & 8) {
    const descriptor = central - after === 16 && u32(after) === 0x08074b50 ? after + 4 : after;
    if (descriptor + 12 !== central || !matchesSizes(descriptor) ||
        (!matchesSizes(14) && (u32(14) || u32(18) || u32(22)))) throw error();
  } else if (after !== central || !matchesSizes(14)) {
    throw error();
  }

  const contents = bytes.subarray(start, after);
  // A spare byte lets us detect an output that would otherwise be silently truncated.
  const csv = method === 0 ? contents : inflateSync(contents, { out: new Uint8Array(size + 1) });
  if (csv.length !== size || crc32(csv) !== crc) throw error();
  return csv;
}

export function readDaily(bytes: Uint8Array): Session {
  const invalid = () => new Error('CSV diario del BCE no válido.');
  const lines = decoder.decode(unpackDaily(bytes)).replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.length !== 2) throw invalid();
  const [header, row] = lines.map(line => line.split(',').map(field => field.replace(/^[ \t]+|[ \t]+$/g, '')));
  if (header.length !== row.length || header.shift() !== 'Date' || header.pop() !== '' || row.pop() !== '') {
    throw invalid();
  }
  const dateParts = row.shift()?.match(/^([1-9]|[12]\d|3[01]) ([A-Z][a-z]+) (\d{4})$/);
  const month = dateParts && months.indexOf(dateParts[2]) + 1;
  if (!dateParts || !month) throw invalid();
  const date = `${dateParts[3]}-${String(month).padStart(2, '0')}-${dateParts[1].padStart(2, '0')}`;
  if (!validDate(date)) throw invalid();
  return { date, quotes: readQuotes(header.map((code, i) => [code, row[i]])) };
}

export function readRecent(bytes: Uint8Array): Session[] {
  const invalid = () => new Error('XML reciente del BCE no válido.');
  if (bytes.length > recentLimit) throw invalid();
  const xml = decoder.decode(bytes);
  let offset = 0;
  // Consume only the official XML grammar; never interpret entities or processing instructions.
  const take = (pattern: RegExp) => {
    pattern.lastIndex = offset;
    const match = pattern.exec(xml);
    if (match) offset = pattern.lastIndex;
    return match;
  };
  const attribute = /[ \t\r\n]+([a-zA-Z:]+)[ \t\r\n]*=[ \t\r\n]*(?:"([^"<&]*)"|'([^'<&]*)')/y;
  const gt = /[ \t\r\n]*>/y, slashGt = /[ \t\r\n]*\/>/y;
  const attributes = (end: RegExp, ...names: string[]) => {
    const values = new Map<string, string>();
    for (let match; (match = take(attribute));) {
      const [, name, doubleQuoted, singleQuoted] = match;
      if (!names.includes(name) || values.has(name)) throw invalid();
      values.set(name, doubleQuoted ?? singleQuoted);
    }
    if (values.size !== names.length || !take(end)) throw invalid();
    return names.map(name => values.get(name)!);
  };

  if (!take(/<\?xml[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(['"])1\.0\1[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(['"])UTF-8\2[ \t\r\n]*\?>/y) ||
      !take(/[ \t\r\n]*<gesmes:Envelope/y)) throw invalid();
  const [gesmes, namespace] = attributes(gt, 'xmlns:gesmes', 'xmlns');
  if (gesmes !== 'http://www.gesmes.org/xml/2002-08-01' || namespace !== 'http://www.ecb.int/vocabulary/2002-08-01/eurofxref' ||
      !take(/[ \t\r\n]*<gesmes:subject[ \t\r\n]*>Reference rates<\/gesmes:subject[ \t\r\n]*>/y) ||
      !take(/[ \t\r\n]*<gesmes:Sender[ \t\r\n]*>/y) ||
      !take(/[ \t\r\n]*<gesmes:name[ \t\r\n]*>European Central Bank<\/gesmes:name[ \t\r\n]*>/y) ||
      !take(/[ \t\r\n]*<\/gesmes:Sender[ \t\r\n]*>[ \t\r\n]*<Cube[ \t\r\n]*>/y)) throw invalid();

  const sessions: Session[] = [];
  const cube = /[ \t\r\n]*<Cube/y, closeCube = /[ \t\r\n]*<\/Cube[ \t\r\n]*>/y;
  while (take(cube)) {
    const [date] = attributes(gt, 'time');
    if (!validDate(date) || (sessions.length && date >= sessions[sessions.length - 1].date)) throw invalid();
    const rates: [string, string][] = [];
    while (take(cube)) {
      const [code, rate] = attributes(slashGt, 'currency', 'rate');
      rates.push([code, rate]);
    }
    if (!take(closeCube)) throw invalid();
    sessions.push({ date, quotes: readQuotes(rates) });
  }
  if (!sessions.length || !take(closeCube) || !take(/[ \t\r\n]*<\/gesmes:Envelope[ \t\r\n]*>[ \t\r\n]*/y) ||
      offset !== xml.length) throw invalid();
  return sessions.reverse();
}
