import { expect, test } from 'vitest';
import { treasuryEdition } from '../scripts/treasury.ts';

const root = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates';
const series = {
  nominal: 'daily_treasury_yield_curve', real: 'daily_treasury_real_yield_curve'
};
const columns = {
  nominal: ['1 Mo', '1.5 Month', '2 Mo', '3 Mo', '4 Mo', '6 Mo', '1 Yr', '2 Yr', '3 Yr',
    '5 Yr', '7 Yr', '10 Yr', '20 Yr', '30 Yr'],
  real: ['5 YR', '7 YR', '10 YR', '20 YR', '30 YR']
};
const fields = {
  nominal: ['BC_1MONTH', 'BC_1_5MONTH', 'BC_2MONTH', 'BC_3MONTH', 'BC_4MONTH', 'BC_6MONTH',
    'BC_1YEAR', 'BC_2YEAR', 'BC_3YEAR', 'BC_5YEAR', 'BC_7YEAR', 'BC_10YEAR', 'BC_20YEAR', 'BC_30YEAR'],
  real: ['TC_5YEAR', 'TC_7YEAR', 'TC_10YEAR', 'TC_20YEAR', 'TC_30YEAR']
};
type Kind = keyof typeof series;
type Format = 'csv' | 'xml';
const nominal = ['4.01', '4.02', '4.03', '4.04', '4.05', '4.06', '4.07', '4.08', '4.09', '4.10', '4.11', '4.12', '4.13', '4.14'];
const real = ['-0.03', '0.00', '2.87', '3.12', '3.27'];
const baseDate = '2026-12-28';

type Row = [date: string, values: string[]];
const url = (year: number, kind: Kind, format: Format) => format === 'csv'
  ? `${root}/daily-treasury-rates.csv/${year}/all?type=${series[kind]}&field_tdr_date_value=${year}&page&_format=csv`
  : `${root}/pages/xml?data=${series[kind]}&field_tdr_date_value=${year}`;

function csv(kind: Kind, rows: Row[], reverse: boolean) {
  const indices = columns[kind].map((_, i) => i);
  if (reverse) indices.reverse();
  return [
    ['Date', ...indices.map(i => `"${columns[kind][i]}"`)].join(','),
    ...rows.map(([date, values]) => `${date.slice(5, 7)}/${date.slice(8)}/${date.slice(0, 4)},${indices.map(i => values[i]).join(',')}`)
  ].join(reverse ? '\r\n' : '\n') + '\n';
}

function xml(kind: Kind, rows: Row[], reverse: boolean) {
  const entries = rows.map(([date, values]) => {
    const terms = fields[kind].map((field, i) => `<d:${field} m:type="Edm.Double">${values[i]}</d:${field}>`);
    if (reverse) terms.reverse();
    return `<entry><id>${root}/pages/xml-item?data=${series[kind]}&amp;id=1</id>
      <title type="text"></title><author><name /></author>
      <link rel="edit" title="Datum" href="/example" /><category term="Datum" scheme="example" />
      <content type="application/xml"><m:properties>
      <d:NEW_DATE m:type="Edm.DateTime">${date}T00:00:00</d:NEW_DATE>
      ${terms.join('\n')}
      ${kind === 'nominal' ? '<d:BC_30YEARDISPLAY m:type="Edm.Double">9.99</d:BC_30YEARDISPLAY>' : ''}
      </m:properties></content></entry>`;
  });
  return `<?xml version="1.0" encoding="utf-8" standalone="yes" ?>
    <feed xml:base="${root}/pages/xml" xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices"
      xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata" xmlns="http://www.w3.org/2005/Atom">
    <title type="text">${kind}</title><updated>2026-12-29T00:00:00Z</updated>
    <link rel="self" title="${kind}" href="${kind}"/>
    ${entries.join('\n')}
    </feed>`;
}

function fixture() {
  const bodies = new Map<string, string>();
  const requests: string[] = [];
  function year(year: number, dates: string[], reverse = false) {
    for (const kind of ['nominal', 'real'] as const) {
      const rows: Row[] = dates.map(date => {
        const values = kind === 'nominal' ? nominal : real;
        if (date !== '2027-01-04') return [date, values];
        return [date, kind === 'nominal' ? values.with(1, '5.02') : values.with(0, '-0.07')];
      });
      bodies.set(url(year, kind, 'csv'), csv(kind, rows, reverse));
      bodies.set(url(year, kind, 'xml'), xml(kind, rows.toReversed(), !reverse));
    }
  }
  year(2026, [baseDate]);
  return {
    requests, year,
    change(kind: Kind, format: Format, mutate: (value: string) => string) {
      const key = url(2026, kind, format);
      bodies.set(key, mutate(bodies.get(key)!));
    },
    async load(url: string) {
      requests.push(url);
      const body = bodies.get(url);
      if (body === undefined) throw Error(`Unexpected request: ${url}`);
      return new TextEncoder().encode(body);
    }
  };
}

const nominalBp = [401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414];
const realBp = [null, null, null, null, null, null, null, null, null, -3, 0, 287, 312, 327];
const data = (...dates: string[]) => JSON.stringify({
  curves: dates.map(date => ({ date, bp: date === '2027-01-04' ? nominalBp.with(1, 502) : nominalBp })),
  realCurves: dates.map(date => date === '2027-01-04' ? realBp.with(9, -7) : realBp)
});

test('uses only the annual Treasury endpoints, joins by date and name, and emits stable reader arrays through the cutoff', async () => {
  const first = fixture();
  first.year(2026, ['2026-12-31', baseDate]);
  first.year(2027, ['2027-01-08', '2027-01-04']);
  const second = fixture();
  second.year(2026, [baseDate, '2026-12-31'], true);
  second.year(2027, ['2027-01-04', '2027-01-08'], true);

  const expected = { through: '2027-01-04', data: data(baseDate, '2026-12-31', '2027-01-04') };
  expect(await treasuryEdition(first.load, '2027-01-05')).toEqual(expected);
  expect(await treasuryEdition(second.load, '2027-01-05')).toEqual(expected);
  const expectedUrls = [2026, 2027].flatMap(year => (['nominal', 'real'] as const).flatMap(kind =>
    [url(year, kind, 'csv'), url(year, kind, 'xml')]));
  for (const { requests } of [first, second]) expect(requests.toSorted()).toEqual(expectedUrls.toSorted());
});

test('keeps the previous year until a new session belongs to the cutoff; it does not manufacture a session', async () => {
  const { load, year } = fixture();
  year(2027, ['2027-01-04']);
  expect(await treasuryEdition(load, '2027-01-01')).toEqual({ through: baseDate, data: data(baseDate) });
});

test.each(['2026-02-29', '2026-1-02', '2025-12-31'])('rejects cutoff %s before requesting data', async cutoff => {
  const { load, requests } = fixture();
  await expect(treasuryEdition(load, cutoff)).rejects.toThrow(`Invalid Treasury cutoff: ${cutoff}`);
  expect(requests).toEqual([]);
});

test.each([
  ['impossible CSV date', 'nominal', 'csv', (s: string) => s.replace('12/28/2026', '02/30/2026'),
    'Invalid Treasury nominal date: 2026-02-30'],
  ['XML observation outside the requested year', 'real', 'xml', (s: string) => s.replace(baseDate, '2027-01-04'),
    'Invalid Treasury real date: 2027-01-04'],
  ['duplicate CSV date', 'real', 'csv', (s: string) => s + s.split('\n')[1] + '\n',
    `Duplicate Treasury real date: ${baseDate}`],
  ['duplicate XML date', 'nominal', 'xml', (s: string) => s.replace('</feed>', `${s.match(/<entry>[\s\S]+<\/entry>/)![0]}</feed>`),
    `Duplicate Treasury nominal date: ${baseDate}`],
  ['missing 1.5-month header', 'nominal', 'csv', (s: string) => s.replace('"1.5 Month"', '"1 Mo"'),
    'Unexpected Treasury nominal CSV header'],
  ['empty CSV cell', 'real', 'csv', (s: string) => s.replace('-0.03', ''),
    `Invalid Treasury real yield: ${baseDate}`],
  ['fractional basis points', 'real', 'xml', (s: string) => s.replace('-0.03', '-0.031'),
    `Invalid Treasury real yield: ${baseDate}`],
  ['unsafe basis-point integer', 'nominal', 'csv', (s: string) => s.replace('4.02', '90071992547409.92'),
    `Invalid Treasury nominal yield: ${baseDate}`],
  ['absent XML observation', 'real', 'xml', (s: string) => s.replace(/<d:TC_5YEAR.*<\/d:TC_5YEAR>/, ''),
    `Missing Treasury real XML field TC_5YEAR: ${baseDate}`],
  ['duplicate XML observation', 'real', 'xml', (s: string) => s.replace(/<d:TC_5YEAR.*<\/d:TC_5YEAR>/, '$&$&'),
    'Duplicate Treasury real XML field: TC_5YEAR'],
  ['truncated XML', 'nominal', 'xml', (s: string) => s.replace('</entry>', ''), 'Invalid Treasury nominal XML'],
  ['CSV/XML date disagreement', 'nominal', 'xml', (s: string) => s.replace(baseDate, '2026-12-29'),
    `Treasury nominal CSV/XML date mismatch: ${baseDate}`],
  ['CSV/XML value disagreement', 'nominal', 'xml', (s: string) => s.replace('4.02', '4.20'),
    `Treasury nominal CSV/XML value mismatch (BC_1_5MONTH): ${baseDate}`]
] satisfies [string, Kind, Format, (s: string) => string, string][])('rejects %s', async (_, kind, format, mutate, message) => {
  const input = fixture();
  input.change(kind, format, mutate);
  await expect(treasuryEdition(input.load, '2026-12-29')).rejects.toThrow(message);
});

test.each([
  ['missing', ''],
  ['wrong', ' xmlns:d="urn:unrelated"'],
  ['duplicate', '$&$&']
])('rejects a %s XML data namespace declaration', async (_, replacement) => {
  const input = fixture();
  input.change('real', 'xml', xml => xml.replace(/ xmlns:d="[^"]+"/, replacement));
  await expect(treasuryEdition(input.load, '2026-12-29')).rejects.toThrow(new Error('Invalid Treasury real XML'));
});

test('rejects nominal and real sessions on different dates even when both sources agree individually', async () => {
  const input = fixture();
  input.change('real', 'csv', value => value.replace('12/28/2026', '12/29/2026'));
  input.change('real', 'xml', value => value.replace(baseDate, '2026-12-29'));
  await expect(treasuryEdition(input.load, '2026-12-29')).rejects.toThrow(`Treasury nominal/real date mismatch: ${baseDate}`);
});

test('rejects an empty earlier year and an edition without any session through the cutoff', async () => {
  const input = fixture();
  await expect(treasuryEdition(input.load, '2026-01-01')).rejects.toThrow('No Treasury sessions through 2026-01-01');
  input.year(2026, []);
  input.year(2027, ['2027-01-04']);
  await expect(treasuryEdition(input.load, '2027-01-04')).rejects.toThrow('No Treasury sessions for 2026');
});
