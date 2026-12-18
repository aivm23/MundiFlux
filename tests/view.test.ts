import { test, expect } from 'vitest';
import { decode, encode, startOf } from '../src/lib/view.ts';

const days = ['2016-12-15', '2016-12-16', '2016-12-19', '2026-12-17'];

test('the base is the previous common session, not an invented Saturday', () => {
  expect(startOf(days, '10A')).toBe(1);
  expect(startOf(days, 'Máx.')).toBe(0);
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
