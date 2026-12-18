import { expect, it } from 'vitest';
import { unzipSync, zipSync } from 'fflate';
import { digest, identifyHistory } from '../src/lib/ecb.ts';
import { editionId, readUpdates } from '../src/lib/updates.ts';
import { syntheticZip } from './pilot-fixture.ts';
import { dailyZip, recentXml } from './updates-fixture.ts';

const dates = ['2026-12-16', '2026-12-17'];
const base = await identifyHistory(syntheticZip(dates));
const last = base.sessions.at(-1)!;
const recent = recentXml([...dates, '2026-12-18', '2026-12-21']);
const daily = dailyZip('2026-12-22');
const pack = zipSync({
  [`2026-12-21-${await digest(recent)}.xml`]: recent,
  [`2026-12-22-${await digest(daily)}.zip`]: daily
});

it('keeps the base identity until original updates extend its dates and bind the new edition', async () => {
  expect(await editionId(base.id)).toBe(base.id);
  const id = await digest(pack);
  const edition = await editionId(base.id, id);
  expect(edition).toMatch(/^[a-f0-9]{64}$/);
  expect(edition).not.toBe(base.id);
  expect(await editionId('1'.repeat(64), id)).not.toBe(edition);
  const added = await readUpdates(pack, last);
  expect(added.map(s => s.date)).toEqual(['2026-12-18', '2026-12-21', '2026-12-22']);
  expect(added.at(-1)!.quotes.CHF).toBe('1.0000');
  expect(base.sessions.map(s => s.date)).toEqual(dates);
});

it('rejects a different original, missing sessions and conflicting overlaps', async () => {
  const entries = unzipSync(pack);
  const [xml, zip] = Object.keys(entries);
  await expect(readUpdates(zipSync({ [zip]: daily }), last)).rejects.toThrow('Falta la sesión prevista: 2026-12-18.');
  await expect(readUpdates(zipSync({ [xml]: daily }), last)).rejects.toThrow(/huella/);
  const other = { ...last, quotes: { ...last.quotes, CHF: '1.00000001' } };
  await expect(readUpdates(pack, other)).rejects.toThrow(/Revisión en cuarentena/);
});
