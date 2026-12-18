import { afterEach, expect, it, vi } from 'vitest';
import { identifyHistory } from '../src/lib/ecb.ts';
import { nextEdition } from '../scripts/daily.ts';
import { syntheticZip } from './pilot-fixture.ts';

const dates = ['2026-12-23', '2026-12-24'];
const active = await identifyHistory(syntheticZip(dates));
const monday = new Date('2026-12-28T16:30:00Z');

afterEach(() => vi.unstubAllGlobals());

it('does not download before the Berlin cutoff, on Christmas or on a weekend', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const time of ['2026-12-25T18:00Z', '2026-12-27T18:00Z', '2026-12-28T16:29Z']) {
    expect(await nextEdition(active, new Date(time))).toBeUndefined();
  }
  expect(fetch).not.toHaveBeenCalled();
});

it('catches up after a missed run and keeps Dec 31 but skips the TARGET New Year closure', async () => {
  const pending = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04'];
  const zip = syntheticZip([...dates, ...pending]);
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(zip)));
  const next = await nextEdition(active, new Date('2027-01-04T16:30Z'));
  expect(next?.bytes).toEqual(zip);
  expect(next?.sessions.slice(2).map(s => s.date)).toEqual(pending);
});

it('accounts for Easter and the change to summer time', async () => {
  const spring = ['2027-03-24', '2027-03-25'];
  const base = await identifyHistory(syntheticZip(spring));
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(syntheticZip([...spring, '2027-03-30']))));
  expect(await nextEdition(base, new Date('2027-03-30T15:29Z'))).toBeUndefined();
  expect((await nextEdition(base, new Date('2027-03-30T15:30Z')))?.sessions.at(-1)?.date).toBe('2027-03-30');
});

it.each([
  [dates, 'Falta la sesión prevista: 2026-12-28.'],
  [[...dates, '2026-12-25'], 'Sesión no prevista: 2026-12-25.'],
  [[...dates, '2026-12-28', '2026-12-29'], 'Sesión no prevista: 2026-12-29.']
] as const)('rejects missing, holiday and future sessions: %j', async (observed, message) => {
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(syntheticZip(observed))));
  await expect(nextEdition(active, monday)).rejects.toThrow(message);
});

it('quarantines a revision but accepts decimal formatting alone', async () => {
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(syntheticZip([...dates, '2026-12-28']))));
  const changed = await identifyHistory(syntheticZip(dates, '1.00000001'));
  await expect(nextEdition(changed, monday)).rejects.toThrow('Revisión en cuarentena: CHF, 2026-12-24, 1.00000001 → 1.0000.');
  const same = await identifyHistory(syntheticZip(dates, '1.00000000'));
  expect((await nextEdition(same, monday))?.sessions).toHaveLength(3);
});

it('stops at the limit of the checked calendar', async () => {
  await expect(nextEdition(active, new Date('2028-01-03T18:00Z'))).rejects.toThrow('Revisar el calendario TARGET para 2028.');
});
