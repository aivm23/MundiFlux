import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzipSync, zipSync } from 'fflate';
import { expect, test } from 'vitest';
import { installHistory } from '../scripts/install.ts';
import { digest } from '../src/lib/ecb.ts';
import { syntheticZip } from './pilot-fixture.ts';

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
  const repacked = zipSync(unzipSync(original));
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

test('a damaged original cannot be mistaken for an empty installation', async ({ onTestFinished }) => {
  const target = await destination(onTestFinished);
  const broken = Buffer.from('not a zip');
  await writeFile(target, broken);
  await expect(installHistory(target, latest)).rejects.toThrow('invalid zip data');
  expect(await readFile(target)).toEqual(broken);
  expect(await readdir(new URL('./', target))).toEqual(['eurofxref-hist.zip']);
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
