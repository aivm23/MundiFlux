import { expect, test } from 'vitest';
import { activeEvent, featuredEvents } from '../src/lib/events.ts';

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

test('the event follows the oriented pair and interval, not the cursor or side view', () => {
  const events = featuredEvents(days);
  const selection = Object.freeze({ from: 'CHF', to: 'EUR', base: 1, at: 1, end: 3, crosses: true } as const);
  expect(activeEvent(events, selection)).toBe(events[0]);
  const after = { ...selection, at: 3, crosses: false };
  expect(activeEvent(events, after)).toBe(events[0]);
  expect(activeEvent(events, { ...selection, from: 'EUR', to: 'CHF' })).toBeUndefined();
  expect(activeEvent(events, { ...selection, base: 0 })).toBeUndefined();
  expect(activeEvent(events, { ...selection, end: 4 })).toBeUndefined();
});
