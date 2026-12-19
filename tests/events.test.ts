import { expect, test } from 'vitest';
import { featuredEvents } from '../src/lib/events.ts';

const days = ['2015-01-13', '2015-01-14', '2015-01-15', '2015-01-16', '2015-01-19'];

test('the Swiss franc episode needs all three sessions in order and next to each other', () => {
  const [event] = featuredEvents(days);
  expect(event.window).toEqual({ from: 'CHF', to: 'EUR', base: 1, at: 2, end: 3 });
  expect(event.url).toMatch(/^https:\/\/www\.snb\.ch\/.*pre_20150115\.en\.pdf$/);
  for (const incomplete of [[], days.slice(2), days.slice(0, 3), days.filter(day => day !== days[2]),
    [days[2], days[1], days[3]], [days[1], days[2], days[0], days[3]]]) {
    expect(featuredEvents(incomplete)).toEqual([]);
  }
});

test('available episodes are ordered by date, not by currency, and never bridge missing sessions', () => {
  const uk = ['2016-06-23', '2016-06-24', '2016-06-27'];
  const jp = ['2022-12-19', '2022-12-20', '2022-12-21'];
  const events = featuredEvents([...days, ...uk, ...jp]);
  expect(events.map(e => e.window)).toEqual([
    { from: 'JPY', to: 'USD', base: 8, at: 9, end: 10 },
    { from: 'GBP', to: 'EUR', base: 5, at: 6, end: 7 },
    { from: 'CHF', to: 'EUR', base: 1, at: 2, end: 3 }
  ]);
  expect(featuredEvents([...days, ...uk.slice(1), ...jp.slice(0, 2)])).toEqual(events.slice(2));
});
