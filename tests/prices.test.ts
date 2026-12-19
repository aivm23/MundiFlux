import { expect, test } from 'vitest';
import { knownLevel, type MonthlyLevel } from '../scripts/prices.ts';

const march = '2025-03';
const publication = new Date('2025-04-10T09:00:00Z');
const release = new Date('2025-04-10T12:00:00Z');
const before = (time: Date) => new Date(time.getTime() - 1);
const first: MonthlyLevel = {
  month: march, level: 105, publishedAt: publication,
  firstSeenAt: new Date('2025-04-10T10:00:00Z'), releasedAt: release
};

test('the March index is not available at month end, nor in the app before release', () => {
  const history = [first];
  expect(knownLevel(history, march, before(publication), 'producer')).toBeNull();
  expect(knownLevel(history, march, publication, 'producer')).toEqual({ level: 105, availableAt: publication });
  expect(knownLevel(history, march, before(release), 'mundiflux')).toBeNull();
  expect(knownLevel(history, march, release, 'mundiflux')).toEqual({ level: 105, availableAt: release });
});

test('a correction replaces the first value only after its own publication and release', () => {
  const corrected = new Date('2025-04-16T14:00:00Z');
  const live = new Date('2025-04-17T12:00:00Z');
  const revision = { month: march, level: 104, publishedAt: corrected, firstSeenAt: corrected, releasedAt: live };
  const history = [revision, first];
  expect(knownLevel(history, march, corrected, 'producer')).toEqual({ level: 104, availableAt: corrected });
  expect(knownLevel(history, march, before(live), 'mundiflux')).toEqual({ level: 105, availableAt: release });
  expect(knownLevel(history, march, live, 'mundiflux')).toEqual({ level: 104, availableAt: live });
  expect(knownLevel(history, march, before(corrected), 'producer')).toEqual(knownLevel([first], march, before(corrected), 'producer'));
});

test('without a reliable publication time, only the first capture of this revision counts', () => {
  const seen = new Date('2025-04-22T09:00:00Z');
  const history = [first, { month: march, level: 107, firstSeenAt: seen }];
  expect(knownLevel(history, march, before(seen), 'producer')?.level).toBe(105);
  expect(knownLevel(history, march, seen, 'producer')).toEqual({ level: 107, availableAt: seen });
  expect(knownLevel(history, march, seen, 'mundiflux')).toEqual({ level: 105, availableAt: release });
});
