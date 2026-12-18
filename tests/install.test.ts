import { mkdtemp, open, readFile, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, test, vi } from 'vitest';
import { installHistory } from '../scripts/install.ts';
import { digest } from '../src/lib/ecb.ts';
import { syntheticZip } from './pilot-fixture.ts';

// Interleave real writes at the exclusive open; inject only the otherwise untestable cleanup failure.
vi.mock('node:fs/promises', async original => {
  const fs = await original<typeof import('node:fs/promises')>();
  return { ...fs, open: vi.fn(fs.open), unlink: vi.fn(fs.unlink) };
});

const dates = ['2025-04-14', '2025-04-15', '2025-04-16', '2025-04-17'];
const original = syntheticZip(dates.slice(0, 3));
const latest = syntheticZip(dates);

async function destination(cleanup: (fn: () => Promise<void>) => void) {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-import-'));
  cleanup(() => rm(root, { recursive: true }));
  return pathToFileURL(join(root, 'eurofxref-hist.zip'));
}

test('first installation, repeat and advance keep the exact ZIP and identify what was installed', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  const repacked = zipSync(unzipSync(original), { level: 6, comment: 'repacked' });
  expect(repacked).not.toEqual(original);
  for (const [bytes, installed] of [[original, original], [repacked, original], [latest, latest]]) {
    const edition = await installHistory(target, bytes);
    expect(edition.id).toBe(await digest(installed));
    expect(await readFile(target)).toEqual(Buffer.from(installed));
    expect(await readdir(new URL('./', target))).toEqual(['eurofxref-hist.zip']);
  }
});

test('an older, incomplete or revised history never replaces the working copy', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  await writeFile(target, latest);
  for (const [candidate, message] of [
    [original, 'El corte retrocede'],
    [syntheticZip(dates.toSpliced(1, 1)), 'Cambio de histórico: 2025-04-15.'],
    [syntheticZip(dates, '0.9900'), 'Revisión en cuarentena: CHF, 2025-04-17']
  ] as const) {
    await expect(installHistory(target, candidate)).rejects.toThrow(message);
    expect(await readFile(target)).toEqual(Buffer.from(latest));
    expect(await readdir(new URL('./', target))).toEqual(['eurofxref-hist.zip']);
  }
});

test('an advance may reformat a rate but cannot revise its eighth decimal', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  const active = syntheticZip(dates.slice(0, 3), '0.9000');
  await writeFile(target, active);
  const name = 'eurofxref-hist.csv';
  const csv = strFromU8(unzipSync(latest)[name]);
  const advance = (rate: string) => zipSync({
    [name]: strToU8(csv.replace('2025-04-16,1.10,1.0000,', `2025-04-16,1.10,${rate},`))
  });
  await expect(installHistory(target, advance('0.90000001')))
    .rejects.toThrow('Revisión en cuarentena: CHF, 2025-04-16, 0.9000 → 0.90000001.');
  expect(await readFile(target)).toEqual(Buffer.from(active));
  const same = advance('0.90000000');
  const installed = await installHistory(target, same);
  expect(installed.sessions[2].quotes.CHF).toBe('0.90000000');
  expect(installed.id).toBe(await digest(same));
  expect(await readFile(target)).toEqual(Buffer.from(same));
});

test('a damaged original cannot be mistaken for an empty installation', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  const broken = Buffer.from('not a zip');
  await writeFile(target, broken);
  await expect(installHistory(target, latest)).rejects.toThrow('invalid zip data');
  expect(await readFile(target)).toEqual(broken);
  expect(await readdir(new URL('./', target))).toEqual(['eurofxref-hist.zip']);
});

test('a delayed writer must compare against the edition installed before it got the lock', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  vi.mocked(open).mockImplementationOnce(async (...args) => {
    await installHistory(target, latest);
    return real.open(...args);
  });
  await expect(installHistory(target, original)).rejects.toThrow('El corte retrocede: 2025-04-17 → 2025-04-16.');
  expect(await readFile(target)).toEqual(Buffer.from(latest));
  expect(await readdir(new URL('./', target))).toEqual(['eurofxref-hist.zip']);
});

test('a failed cleanup reports both errors and preserves the lock until explicit recovery', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  const pending = new URL('./pending.zip', target);
  await writeFile(target, latest);
  const denied = new Error('EACCES');
  vi.mocked(unlink).mockRejectedValueOnce(denied);
  const message = 'El corte retrocede: 2025-04-17 → 2025-04-16.';
  await expect(installHistory(target, original)).rejects.toMatchObject({
    message, errors: [expect.objectContaining({ message }), denied]
  });
  await expect(installHistory(target, latest)).rejects.toMatchObject({ code: 'EEXIST' });
  expect(await readFile(target)).toEqual(Buffer.from(latest));

  // The failed call has finished and there is no other writer in this directory.
  await rename(pending, new URL('./interrupted.zip', target));
  const next = syntheticZip([...dates, '2025-04-22']);
  await installHistory(target, next);
  expect(await readFile(target)).toEqual(Buffer.from(next));
  expect(await readFile(new URL('./interrupted.zip', target))).toHaveLength(0);
});

test('a second writer cannot truncate or clean up another promotion', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  const pending = new URL('./pending.zip', target);
  await writeFile(target, original);
  await writeFile(pending, 'other writer');
  await expect(installHistory(target, latest)).rejects.toMatchObject({ code: 'EEXIST' });
  expect(await readFile(pending, 'utf8')).toBe('other writer');
  expect(await readFile(target)).toEqual(Buffer.from(original));
});
