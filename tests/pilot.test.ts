import { expect, test } from 'vitest';
import { checkCutoff, reconcile } from '../scripts/pilot.ts';
import { syntheticZip } from './pilot-fixture.ts';

const initial = ['2025-04-14', '2025-04-15'];
const expected = [...initial, '2025-04-16', '2025-04-17', '2025-04-22', '2025-04-23', '2025-04-24'];
const start = () => reconcile(undefined, initial, async () => syntheticZip(initial));

test('five scheduled sessions advance without inventing holiday data or duplicate editions', async () => {
  let active = await start();
  for (let count = initial.length + 1; count <= expected.length; count++) {
    const due = expected.slice(0, count);
    active = await reconcile(active, due, async () => syntheticZip(due));
    expect(active.sessions.map(s => s.date)).toEqual(due);
    expect(checkCutoff(active, due)).toEqual({ status: 'current', missing: [] });
    if (due.at(-1) === '2025-04-17') {
      // No new session is due during the Easter break.
      expect(await reconcile(active, due, async () => syntheticZip(due))).toBe(active);
      expect(active.sessions.at(-1)?.date).toBe('2025-04-17');
    }
  }
});

test('a separate cutoff check notices a missed job even if the job never ran', async () => {
  const active = await start();
  expect(checkCutoff(active, expected.slice(0, 3))).toEqual({ status: 'late', missing: ['2025-04-16'] });
  expect(checkCutoff(active, expected.slice(0, 4))).toEqual({
    status: 'incident', missing: ['2025-04-16', '2025-04-17']
  });
});

test('an outage or an incomplete response never changes the prior series or its cutoff', async () => {
  const active = await start();
  const prior = structuredClone(active);
  await expect(reconcile(active, expected, async () => { throw new Error('HTTP 503'); })).rejects.toThrow('HTTP 503');
  expect(active).toEqual(prior);
  await expect(reconcile(active, expected, async () => syntheticZip(expected).slice(0, -30))).rejects.toThrow();
  expect(active).toEqual(prior);
  await expect(reconcile(active, expected, async () => syntheticZip(expected.slice(0, -1))))
    .rejects.toThrow('Falta la sesión prevista: 2025-04-24.');
  expect(active).toEqual(prior);
});

test('an older pilot cutoff keeps the historical diagnostic', async () => {
  const dates = expected.slice(0, 3);
  const active = await reconcile(undefined, dates, async () => syntheticZip(dates));
  const before = structuredClone(active);
  await expect(reconcile(active, initial, async () => syntheticZip(initial)))
    .rejects.toMatchObject({ message: 'Cambio de histórico: 2025-04-16.' });
  expect(active).toEqual(before);
});

test('an extra holiday row is not a missing session after the break', async () => {
  const active = await start();
  const prior = structuredClone(active);
  const extra = expected.toSpliced(4, 0, '2025-04-18');
  await expect(reconcile(active, expected, async () => syntheticZip(extra)))
    .rejects.toThrow('Sesión no prevista: 2025-04-18.');
  expect(active).toEqual(prior);
  await expect(reconcile(active, expected, async () => syntheticZip(expected.toSpliced(4, 1))))
    .rejects.toThrow('Falta la sesión prevista: 2025-04-22.');
  expect(active).toEqual(prior);
});

test('a retroactive correction is quarantined and identifies the exact observation', async () => {
  const active = await start();
  const prior = structuredClone(active);
  await expect(reconcile(active, initial, async () => syntheticZip(initial, '0.9900')))
    .rejects.toThrow('Revisión en cuarentena: CHF, 2025-04-15, 1.0000 → 0.9900.');
  expect(active).toEqual(prior);
});
