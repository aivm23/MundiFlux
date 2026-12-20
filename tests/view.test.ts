import { test, expect } from 'vitest';
import { decode, encode, inEdition, normalizeEnd, rangeIssue, resolveRange, startOf, withCurrency } from '../src/lib/view.ts';

const days = ['2016-12-15', '2016-12-16', '2016-12-19', '2026-12-17'];

test('the base is the previous common session, not an invented Saturday', () => {
  expect(startOf(days, '10A')).toBe(1);
  expect(startOf(days, 'Máx.')).toBe(0);
});

test('the two requested dates resolve to distinct common sessions inside the edition', () => {
  expect(resolveRange(days, '2016-12-17', '2016-12-20')).toEqual({ base: 1, end: 2 });
  expect(resolveRange(days, days[0], days[3])).toEqual({ base: 0, end: 3 });
  expect(resolveRange(days, '2016-12-17', '2016-12-18')).toBeNull();
  expect(resolveRange(days, days[2], days[1])).toBeNull();
  expect(resolveRange(days, '2016-12-14', days[3])).toBeNull();
  expect(resolveRange(days, days[1], '2026-12-18')).toBeNull();
  expect(resolveRange(days, days[0], '20240-01-02')).toBeNull();
});

test('invalid civil dates cannot fall back to a previous market session', () => {
  for (const invalid of ['2024-02-30', '2024-0x-22', '2019-02-29']) {
    expect(resolveRange(days, days[0], invalid)).toBeNull();
    expect(resolveRange(days, invalid, days[3])).toBeNull();
  }
  expect(resolveRange(days, days[0], '2024-02-29')).toEqual({ base: 0, end: 2 });
});

test('selecting the opposite currency swaps only the pair', () => {
  const selected = Object.freeze({
    from: 'CHF', to: 'EUR', base: 0, end: 2, at: 1, crosses: true
  } as const);
  const before = encode(selected, days, 'demo');
  for (const next of [
    withCurrency(selected, 'from', 'EUR'),
    withCurrency(selected, 'to', 'CHF')
  ]) {
    expect(next).toStrictEqual({ from: 'EUR', to: 'CHF' });
    const link = encode({ ...selected, ...next }, days, 'demo');
    expect(decode(link, days, 'demo')).toStrictEqual({ ...selected, ...next });
  }
  expect(encode(selected, days, 'demo')).toBe(before);
});

test('selecting the last day has the same state and v1 link as omitting the end', () => {
  const initial = { from: 'CHF', to: 'EUR', base: 0, at: 1 } as const;
  for (const end of [2, 3]) {
    const selected = normalizeEnd({ ...initial, end }, days);
    expect(selected).toStrictEqual(end === 3 ? initial : { ...initial, end });
    const hash = encode({ ...initial, end }, days, 'demo');
    expect(encode(selected, days, 'demo')).toBe(hash);
    expect(decode(hash, days, 'demo')).toStrictEqual(selected);
  }
});

test('an empty edition contains no selectable dates', () => {
  expect(inEdition([], '2019-02-28')).toBe(false);
});

test.each([
  [days[0], '2024-02-30', 'outside'],
  [days[2], days[1], 'order'],
  [days[1], days[1], null],
  ['', days[2], 'incomplete']
] as const)('diagnose %s to %s before settling on distinct sessions', (start, finish, issue) => {
  expect(rangeIssue(days, start, finish)).toBe(issue);
  expect(resolveRange(days, start, finish)).toBeNull();
});

test('a historical end is distinct from the cursor; old links still cover the whole edition', () => {
  const old = '#v=1&set=MF11&method=1.0&view=strength&pair=CHF-EUR&base=2016-12-15&from=2016-12-15&to=2026-12-17&at=2016-12-16&edition=demo';
  const range = { from: 'CHF', to: 'EUR', base: 0, at: 1 } as const;
  expect(encode(range, days, 'demo')).toBe(old);
  expect(decode(old, days, 'demo')).toEqual(range);
  const historical = old.replace('to=2026-12-17', 'to=2016-12-19');
  expect(encode({ ...range, end: 2 }, days, 'demo')).toBe(historical);
  expect(decode(historical, days, 'demo')).toEqual({ ...range, end: 2 });
  expect(decode(historical.replace('at=2016-12-16', 'at=2026-12-17'), days, 'demo')).toBeNull();
  expect(decode(historical.replace('to=2016-12-19', 'to=2016-12-18'), days, 'demo')).toBeNull();
});

test('the alternate crosses view shares the same window, base and ordered pair', () => {
  const selected = { from: 'EUR', to: 'CHF', base: 0, end: 2, at: 1, crosses: true } as const;
  const link = encode(selected, days, 'demo');
  expect(link).toContain('view=crosses');
  expect(decode(link, days, 'demo')).toEqual(selected);
  expect(decode('#' + link.slice(1).split('&').reverse().join('&'), days, 'demo')).toEqual(selected);
  expect(decode(link + '&view=strength', days, 'demo')).toBeNull();
  expect(decode(link.replace('view=crosses', 'view=unknown'), days, 'demo')).toBeNull();
});

test('links round trip in the requested edition or fail without silently substituting another view', () => {
  const selected = { from: 'CHF', to: 'EUR', base: 1, at: 2 } as const;
  const hash = encode(selected, days, 'demo');
  expect(decode(hash, days, 'demo')).toEqual(selected);
  expect(decode(hash, days, 'other')).toBeNull();
  expect(decode(hash.replace('CHF-EUR', 'EUR-EUR'), days, 'demo')).toBeNull();
  expect(decode(hash.replace('method=1.0', 'method=2.0'), days, 'demo')).toBeNull();
  expect(decode(hash.replace('at=2016-12-19', 'at=2016-12-15'), days, 'demo')).toBeNull();
});
