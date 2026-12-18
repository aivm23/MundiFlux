import { afterEach, expect, it, vi } from 'vitest';
import { unzipSync } from 'fflate';
import { digest, identifyHistory } from '../src/lib/ecb.ts';
import { readUpdates } from '../src/lib/updates.ts';
import { nextEdition } from '../scripts/daily.ts';
import { syntheticZip } from './pilot-fixture.ts';
import { dailyZip, recentXml } from './updates-fixture.ts';

const dates = ['2026-12-23', '2026-12-24'];
const active = await identifyHistory(syntheticZip(dates));
const monday = new Date('2026-12-28T16:30:00Z');

afterEach(() => vi.unstubAllGlobals());

it('does not download before the Berlin cutoff, on Christmas or on a weekend', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const time of ['2026-12-25T18:00Z', '2026-12-27T18:00Z', '2026-12-28T16:29Z']) {
    expect(await nextEdition(last, new Date(time))).toBeUndefined();
  }
  expect(fetch).not.toHaveBeenCalled();
});

const last = active.sessions.at(-1)!;
const dailyURL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref.zip';
const recentURL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';

function respond(bytes: Uint8Array) {
  const fetch = vi.fn(async (_url: string) => new Response(new Uint8Array(bytes)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('requests only one original daily ZIP, preserves its bytes and extends previous updates', async () => {
  const zip = dailyZip('2026-12-28');
  const fetch = respond(zip);
  const next = (await nextEdition(last, monday))!;
  expect(fetch.mock.calls.map(c => c[0])).toEqual([dailyURL]);
  expect(unzipSync(next.bytes)).toEqual({ [`2026-12-28-${await digest(zip)}.zip`]: zip });
  expect(next.sessions.map(s => s.date)).toEqual(['2026-12-28']);
  const later = dailyZip('2026-12-29');
  respond(later);
  const second = (await nextEdition(next.sessions[0], new Date('2026-12-29T16:30Z'), next.bytes))!;
  expect(Object.values(unzipSync(second.bytes))).toEqual([zip, later]);
  expect((await readUpdates(second.bytes, last)).map(s => s.date)).toEqual(['2026-12-28', '2026-12-29']);
});

it('recovers missed sessions from the original recent XML, including Dec 31 but skipping the TARGET New Year closure', async () => {
  const pending = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04'];
  const xml = recentXml([...dates, ...pending]);
  const fetch = respond(xml);
  const next = (await nextEdition(last, new Date('2027-01-04T16:30Z')))!;
  expect(fetch.mock.calls.map(c => c[0])).toEqual([recentURL]);
  expect(unzipSync(next.bytes)).toEqual({ [`2027-01-04-${await digest(xml)}.xml`]: xml });
  expect(next.sessions.map(s => s.date)).toEqual(pending);
});

it('accounts for Easter and the change to summer time', async () => {
  const base = { ...last, date: '2027-03-25' };
  respond(dailyZip('2027-03-30'));
  expect(await nextEdition(base, new Date('2027-03-30T15:29Z'))).toBeUndefined();
  expect((await nextEdition(base, new Date('2027-03-30T15:30Z')))?.sessions.at(-1)?.date).toBe('2027-03-30');
});

it.each([
  ['2026-12-24', 'Falta la sesión prevista: 2026-12-28.'],
  ['2026-12-25', 'Sesión no prevista: 2026-12-25.'],
  ['2026-12-29', 'Falta la sesión prevista: 2026-12-28.']
])('rejects missing, holiday and future sessions: %s', async (observed, message) => {
  respond(dailyZip(observed));
  await expect(nextEdition(last, monday)).rejects.toThrow(message);
});

it('quarantines a revision in the overlap but accepts decimal formatting alone', async () => {
  const now = new Date('2026-12-29T16:30Z');
  respond(recentXml([...dates, '2026-12-28', '2026-12-29']));
  const changed = { ...last, quotes: { ...last.quotes, CHF: '1.00000001' } };
  await expect(nextEdition(changed, now)).rejects.toThrow('Revisión en cuarentena: CHF, 2026-12-24, 1.00000001 → 1.0000.');
  const same = { ...last, quotes: { ...last.quotes, CHF: '1.00000000' } };
  expect((await nextEdition(same, now))?.sessions).toHaveLength(2);
});

it('refuses to fill a gap beyond the recent feed or skip an expected session', async () => {
  const now = new Date('2026-12-29T16:30Z');
  respond(recentXml(['2026-12-28', '2026-12-29']));
  await expect(nextEdition(last, now)).rejects.toThrow(/solapamiento/);
  respond(recentXml([...dates, '2026-12-29']));
  await expect(nextEdition(last, now)).rejects.toThrow('Falta la sesión prevista: 2026-12-28.');
});

it('stops at the limit of the checked calendar', async () => {
  await expect(nextEdition(last, new Date('2028-01-03T18:00Z'))).rejects.toThrow('Revisar el calendario TARGET para 2028.');
});
