import { expect, test } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { readDaily, readRecent } from '../src/lib/observations.ts';

const filename = 'eurofxref.csv';
const header = 'Date, USD, JPY, CZK, GBP, SEK, CHF, NOK, AUD, CAD, CNY, NZD, ';
const row = '9 January 2026, 1.2, 170, 24.500, 0.8000, 11, 0.90000000, 10, 1.6, 1.5, 7, 1.9, ';
const csv = `${header}\n${row}\n`;
const zip = (text: string, name = filename) => zipSync({ [name]: strToU8(text) });
const quotes = { EUR: '1', USD: '1.2', JPY: '170', GBP: '0.8000', SEK: '11', CHF: '0.90000000',
  NOK: '10', AUD: '1.6', CAD: '1.5', CNY: '7', NZD: '1.9' };

test('read one official daily CSV row, retaining MF11 decimals and normalizing the English date', () => {
  expect(readDaily(zip(csv))).toEqual({ date: '2026-01-09', quotes });
  const leap = csv.replace('9 January 2026', '29 February 2024').replaceAll('\n', '\r\n');
  expect(readDaily(zip(leap))).toEqual({ date: '2024-02-29', quotes });
});

test.each([
  ['non-English date', csv.replace('January', 'Enero')],
  ['invalid civil date', csv.replace('9 January 2026', '29 February 2026')],
  ['incomplete row', csv.replace('1.9, ', ', ')],
  ['missing trailing comma', csv.replace('1.9, ', '1.9')],
  ['missing member', csv.replace('USD, ', 'HKD, ')],
  ['duplicate currency outside MF11', csv.replace('NZD, ', 'CZK, ')],
  ['explicit EUR', csv.replace('CZK, ', 'EUR, ')],
  ['another row', `${csv}${row}\n`]
])('reject daily CSV with %s', (_, input) => {
  expect(() => readDaily(zip(input))).toThrow();
});

test.each([
  ['wrong entry name', zip(csv, 'folder/eurofxref.csv')],
  ['more than one entry', zipSync({ [filename]: strToU8(csv), 'extra.csv': strToU8(csv) })],
  ['no entries', zipSync({})],
  ['too many archive bytes', new Uint8Array(8193)],
  ['too many expanded bytes', zip(csv + ' '.repeat(8192))],
  ['truncated archive', zip(csv).subarray(0, -1)],
  ['invalid UTF-8', zipSync({ [filename]: Uint8Array.of(0xff) })]
])('reject daily ZIP with %s', (_, input) => {
  expect(() => readDaily(input)).toThrow();
});

test('reject a single-entry ZIP whose content disagrees with its recorded CRC or local filename', () => {
  const stored = () => zipSync({ [filename]: strToU8(csv) }, { level: 0 });
  const wrongCRC = stored();
  const rate = 30 + filename.length + header.length + 1 + '9 January 2026, '.length;
  wrongCRC[rate] = '2'.charCodeAt(0);
  const wrongName = stored();
  wrongName[30] = 'x'.charCodeAt(0);
  expect(() => readDaily(wrongCRC)).toThrow();
  expect(() => readDaily(wrongName)).toThrow();
});

const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
const envelope = '<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">';
const sender = '<gesmes:subject>Reference rates</gesmes:subject><gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>';
const rates = Object.entries({ ...quotes, CZK: '24.5' }).filter(([code]) => code !== 'EUR')
  .map(([code, rate]) => `<Cube currency="${code}" rate="${rate}"/>`).join('');
const session = (date: string, contents = rates) => `<Cube time="${date}">${contents}</Cube>`;
const feed = (...sessions: string[]) => `${declaration}${envelope}${sender}<Cube>${sessions.join('')}</Cube></gesmes:Envelope>`;
const newer = session('2026-01-09');
const older = session('2026-01-08', rates.replace('1.2', '1.1'));
const xml = feed(newer, older);

test('read the official compact XML newest first and return oldest first without rounding', () => {
  expect(readRecent(strToU8(xml))).toEqual([
    { date: '2026-01-08', quotes: { ...quotes, USD: '1.1' } },
    { date: '2026-01-09', quotes }
  ]);
});

test('accept XML single quotes, XML whitespace and reordered attributes', () => {
  const spaced = feed(newer).replace(/currency="USD" rate="1.2"/, `rate = '1.2'\n\t currency='USD' `)
    .replaceAll('"', "'").replaceAll('><', '>\r\n\t<');
  expect(readRecent(strToU8(spaced))).toEqual([{ date: '2026-01-09', quotes }]);
});

test.each([
  ['no sessions', feed()],
  ['ascending sessions', feed(older, newer)],
  ['duplicate date', feed(newer, newer)],
  ['invalid civil date', xml.replace('2026-01-09', '2026-02-29')],
  ['missing currency', xml.replace('<Cube currency="USD" rate="1.2"/>', '')],
  ['duplicate currency outside MF11', xml.replace('currency="USD"', 'currency="CZK"')],
  ['duplicate attribute', xml.replace('rate="1.2"', 'rate="1.2" rate="1.2"')],
  ['unknown attribute', xml.replace('rate="1.2"', 'rate="1.2" extra="1"')],
  ['wrong namespace', xml.replace('www.ecb.int', 'example.org')],
  ['unknown element', xml.replace('</gesmes:Sender>', '</gesmes:Sender><Unknown/>')],
  ['wrong nesting', xml.replace('</Cube></gesmes:Envelope>', '</Cube></Cube></gesmes:Envelope>')],
  ['nonempty currency element', xml.replace('rate="1.2"/>', 'rate="1.2">text</Cube>')],
  ['truncation', xml.slice(0, -1)],
  ['second document', xml + xml],
  ['embedded code', xml.replace('</gesmes:Sender>', '</gesmes:Sender><?example run?>')],
  ['external entity declarations', xml.replace(declaration, `${declaration}<!DOCTYPE example SYSTEM "https://example.org/a.xml">`)],
  ['entity references', xml.replace('rate="1.2"', 'rate="&#49;.2"')]
])('reject recent feed with %s', (_, input) => {
  expect(() => readRecent(strToU8(input))).toThrow();
});

test.each(['0.00000000', '-1', '1e2', '1.123456789', 'N/A'])('reject non-positive or non-decimal MF11 rates: %s', rate => {
  expect(() => readDaily(zip(csv.replace('1.2, ', `${rate}, `)))).toThrow();
  expect(() => readRecent(strToU8(xml.replace('rate="1.2"', `rate="${rate}"`)))).toThrow();
});

test('reject oversized and non-UTF-8 recent XML', () => {
  expect(() => readRecent(strToU8(xml + ' '.repeat(131_072)))).toThrow();
  expect(() => readRecent(Uint8Array.of(0xff))).toThrow();
});
