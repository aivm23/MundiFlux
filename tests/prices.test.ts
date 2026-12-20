import { expect, test } from 'vitest';
import { knownLevel, realChange, type MonthlyLevel } from '../scripts/prices.ts';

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

// FX is partner currency per domestic unit. Both CPIs are levels, not inflation rates.
const february = '2025-02';
const early = new Date('2025-03-12T09:00:00Z');
const april = new Date('2025-04-01T00:00:00Z');
const level = (month: string, level: number, time: Date) => ({ month, level, firstSeenAt: time, releasedAt: time });
const series = (a: number, b: number) => [level(february, a, early), level(march, b, april)];
const panel = { fx: series(2, 2), domesticCpi: [level(february, 100, early), first], partnerCpi: series(200, 204) };

test('equal price changes cancel even when CPI base levels differ', () => {
  const data = { ...panel, fx: series(2, 1.98), partnerCpi: series(200, 210) };
  const result = realChange(data, february, march, release, 'producer')!;
  expect(result.nominal).toBeCloseTo(-0.01, 12);
  expect(result.real).toBeCloseTo(result.nominal, 12);
  expect(result.availableAt).toEqual(publication);
});

test('5% vs 2% inflation: +2.94% real with flat FX, +1.91% after a 1% nominal depreciation', () => {
  const flat = realChange(panel, february, march, release, 'mundiflux')!;
  expect(flat.nominal).toBe(0);
  expect(flat.real).toBeCloseTo(0.02941176470588235, 12);
  expect(flat.availableAt).toEqual(release);
  const lower = realChange({ ...panel, fx: series(2, 1.98) }, february, march, release, 'mundiflux')!;
  expect(lower.nominal).toBeCloseTo(-0.01, 12);
  expect(lower.real).toBeCloseTo(0.01911764705882353, 12);
});

test('no carry-forward, incomplete month or calculation before the last required input is available', () => {
  expect(realChange(panel, february, march, before(publication), 'producer')).toBeNull();
  expect(realChange(panel, february, march, before(release), 'mundiflux')).toBeNull();
  const missing = { ...panel, partnerCpi: [panel.partnerCpi[0]] };
  expect(realChange(missing, february, march, release, 'producer')).toBeNull();
  const estimates = [level(february, 100, early), level(march, 105, early)];
  expect(realChange({ fx: estimates, domesticCpi: estimates, partnerCpi: estimates },
    february, march, before(april), 'producer')).toBeNull();
});

test('a revised base changes the calculation only at its own cutoff, never retroactively', () => {
  const revision = new Date('2025-05-01T00:00:00Z');
  const updated = { ...panel, domesticCpi: [...panel.domesticCpi, level(february, 105, revision)] };
  const current = realChange(updated, february, march, revision, 'producer')!;
  expect(current.real).toBeCloseTo(-0.0196078431372549, 12);
  expect(current.availableAt).toEqual(revision);
  expect(realChange(updated, february, march, release, 'producer')).toEqual(
    realChange(panel, february, march, release, 'producer'));
});

// Eurostat extracts, sources and capture times: docs/05a-api-evidence.md, “Precios”.
const september = '2026-09';
const revisedEuroArea = { month: september, level: 104.32, firstSeenAt: new Date('2026-12-19T23:09:48.437Z') };

test('the September euro area HICP changes only at the flash, full and revised cutoffs', () => {
  // In this prc_hicp_fpd response FIN precedes FLS, unlike the publication order.
  const index = { FIN: 0, FLS: 1 };
  const values = [104.31, 104.30];
  const firstSeenAt = new Date('2026-12-19T23:09:47.565Z');
  // Model the day after each announcement, not an official release timestamp.
  const flash = new Date('2026-10-03T00:00:00Z');
  const full = new Date('2026-10-17T00:00:00Z');
  const history = [
    { month: september, level: values[index.FLS], firstSeenAt, publishedAt: flash },
    { month: september, level: values[index.FIN], firstSeenAt, publishedAt: full },
    revisedEuroArea
  ];
  const expected = [
    { level: 104.30, availableAt: flash },
    { level: 104.31, availableAt: full },
    { level: 104.32, availableAt: revisedEuroArea.firstSeenAt }
  ];
  for (const rows of [history, history.toReversed()]) {
    for (const [i, next] of expected.entries()) {
      const at = next.availableAt;
      expect(knownLevel(rows, september, before(at), 'producer')).toEqual(expected[i - 1] ?? null);
      expect(knownLevel(rows, september, at, 'producer')).toEqual(next);
      expect(knownLevel(rows, september, before(at), 'mundiflux')).toBeNull();
      expect(knownLevel(rows, september, at, 'mundiflux')).toBeNull();
    }
  }
});

test('the EUR/SEK change adjusted for both HICPs becomes available at the last Eurostat capture', () => {
  const august = '2026-08';
  const ratesSeen = new Date('2026-12-20T07:48:05.615Z');
  const pricesSeen = new Date('2026-12-20T07:48:06.347Z');
  const data = {
    fx: [
      { month: august, level: 11.0232, firstSeenAt: ratesSeen },
      { month: september, level: 11.2329, firstSeenAt: ratesSeen }
    ],
    domesticCpi: [{ month: august, level: 103.69, firstSeenAt: pricesSeen }, revisedEuroArea],
    partnerCpi: [
      { month: august, level: 100.52, firstSeenAt: pricesSeen },
      { month: september, level: 101.47, firstSeenAt: pricesSeen }
    ]
  };
  expect(realChange(data, august, september, before(pricesSeen), 'producer')).toBeNull();
  expect(realChange(data, august, september, pricesSeen, 'mundiflux')).toBeNull();
  const result = realChange(data, august, september, pricesSeen, 'producer')!;
  expect(result.availableAt).toEqual(pricesSeen);
  expect(result.nominal).toBeCloseTo(0.019023514043109079, 12);
  expect(result.real).toBeCloseTo(0.015616455620927865, 12);
});
