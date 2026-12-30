import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import * as data from '../scripts/data.ts';
import { decodeMarkets, readMarketFiles, writeMarketFiles } from '../scripts/marketFiles.ts';
import { digest, source } from '../src/lib/ecb.ts';
import { marketFixture } from './market-fixture.ts';
import { syntheticZip } from './pilot-fixture.ts';

const adapters = vi.hoisted(() => ({
  portfolio: vi.fn(), futures: vi.fn(), treasury: vi.fn(), balances: vi.fn(), rates: vi.fn(), credit: vi.fn()
}));
vi.mock('../scripts/capital.ts', async original => ({
  ...await original<typeof import('../scripts/capital.ts')>(),
  portfolioEdition: adapters.portfolio, futuresEdition: adapters.futures
}));
vi.mock('../scripts/treasury.ts', () => ({ treasuryEdition: adapters.treasury }));
vi.mock('../scripts/eurosystem.ts', () => ({ balancesEdition: adapters.balances, ratesEdition: adapters.rates }));
vi.mock('../scripts/credit.ts', () => ({ creditEdition: adapters.credit }));

const fixture = marketFixture();
const keys = Object.keys(adapters) as (keyof typeof adapters)[];
const encode = (edition: typeof fixture) => Buffer.from(JSON.stringify(edition));
const previous = encode(fixture);
const now = new Date('2026-12-30T23:30:00Z');
const cutoff = '2026-12-31';
const atCutoff = Object.fromEntries(keys.map(key => [key, { ...fixture[key], accessed: cutoff }])) as typeof fixture;
const url = (key: string) => `https://example.invalid/${key}`;
const invalidEdition = 'Edición de Capital y Liquidez no válida.';

beforeEach(() => {
  for (const key of keys) adapters[key].mockReset().mockImplementation(async (load, asOf) => {
    expect(asOf).toBe(cutoff);
    await load(url(key));
    const { through, data } = fixture[key];
    return { through, data };
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function provider(respond = (_url: string) => new Response('synthetic provider response')) {
  const fetch = vi.fn(async (request: string, _opts: RequestInit) => respond(request));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('acquires six canonical projections using the Berlin date and bounded unauthenticated requests', async () => {
  const fetch = provider();
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const bytes = await data.acquireMarkets(now);
  expect(Buffer.isBuffer(bytes)).toBe(true);
  expect(bytes).toEqual(encode(atCutoff));
  expect(decodeMarkets(bytes)).toEqual(atCutoff);
  expect(fetch.mock.calls).toEqual(keys.map(key => [url(key), { redirect: 'error', signal: expect.any(AbortSignal) }]));
  expect(timeout.mock.calls).toEqual(keys.map(() => [30_000]));
  expect(warn).not.toHaveBeenCalled();
});

it('rejects noncanonical previous bytes before requesting any data', async () => {
  const fetch = provider();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const noncanonical = Buffer.concat([previous, Buffer.from('\n')]);
  await expect(data.acquireMarkets(now, noncanonical)).rejects.toThrow(invalidEdition);
  expect(noncanonical).toEqual(Buffer.concat([previous, Buffer.from('\n')]));
  expect(fetch).not.toHaveBeenCalled();
  for (const key of keys) expect(adapters[key]).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});

it('rejects an invalid result even when all six acquisitions return data', async () => {
  const fetch = provider();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  adapters.treasury.mockImplementation(async load => {
    await load(url('treasury'));
    return { ...fixture.treasury, data: fixture.treasury.data.replace('345,345,', '') };
  });
  await expect(data.acquireMarkets(now)).rejects.toThrow(invalidEdition);
  expect(fetch.mock.calls.map(([request]) => request)).toEqual(keys.map(url));
  expect(warn).not.toHaveBeenCalled();
});

it('warns once per retained key without payloads and preserves access dates while another source changes', async () => {
  const fetch = provider(request => {
    if (request === url('credit')) throw Error('private provider payload');
    return new Response('synthetic provider response');
  });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const revised = { ...fixture.portfolio, data: fixture.portfolio.data.replace('"assetsTenths":-10', '"assetsTenths":-15'), accessed: cutoff };
  adapters.portfolio.mockImplementation(async load => {
    await load(url('portfolio'));
    return revised;
  });
  adapters.futures.mockImplementation(async load => {
    await load(url('futures'));
    return { ...fixture.futures, through: '2026-12-18' };
  });
  const input = new Uint8Array(previous);
  await expect(data.acquireMarkets(now, input)).resolves.toEqual(encode({ ...fixture, portfolio: revised }));
  expect(input).toEqual(new Uint8Array(previous));
  expect(fetch.mock.calls.map(([request]) => request)).toEqual(keys.map(url));
  expect(warn.mock.calls).toEqual([
    ['Capital y Liquidez: se conserva el último corte de futures.'],
    ['Capital y Liquidez: se conserva el último corte de credit.']
  ]);
});

it.each([false, true])('limits a streamed response to 8 MiB (extra byte: %s)', async extra => {
  const chunk = new Uint8Array(4 * 1024 * 1024);
  const fetch = provider(request => new Response(request === url('credit') ? new ReadableStream({
    start(controller) {
      controller.enqueue(chunk);
      controller.enqueue(chunk);
      if (extra) controller.enqueue(new Uint8Array(1));
      controller.close();
    }
  }) : 'synthetic provider response'));
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const creditLength = vi.fn();
  adapters.credit.mockImplementation(async load => {
    creditLength((await load(url('credit'))).byteLength);
    return fixture.credit;
  });
  if (extra) {
    await expect(data.acquireMarkets(now)).rejects.toThrow(/^Unavailable market block: credit$/);
    expect(creditLength).not.toHaveBeenCalled();
  } else {
    await expect(data.acquireMarkets(now)).resolves.toEqual(encode(atCutoff));
    expect(creditLength.mock.calls).toEqual([[8 * 1024 * 1024]]);
  }
  expect(fetch.mock.calls.map(([request]) => request)).toEqual(keys.map(url));
  expect(warn).not.toHaveBeenCalled();
});

const fxDates = ['2026-12-28', '2026-12-29'];
const history = syntheticZip(fxDates);
const fxName = 'eurofxref-hist.zip';
const marketDir = 'src/lib/markets';
const dataURL = new URL('../scripts/data.ts', import.meta.url);

async function checkout() {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-market-data-'));
  onTestFinished(() => rm(root, { recursive: true }));
  await mkdir(join(root, 'src/lib'), { recursive: true });
  await mkdir(join(root, 'scripts'));
  await copyFile(dataURL, join(root, 'scripts/data.ts'));
  const fx = join(root, 'src/lib', fxName);
  return { root, fx };
}

async function run(root: string, response = history) {
  const requests = join(root, 'requests.json');
  // Run the real entry point and filesystem install, with no access to providers or local snapshots.
  const marketStub = `export async function refreshMarkets() {
    globalThis.marketRequests.push('markets');
    return { edition: ${JSON.stringify(fixture)}, retained: [] };
  }`;
  const preload = `import { registerHooks } from 'node:module';
    import { writeFileSync } from 'node:fs';
    import { pathToFileURL } from 'node:url';
    const entry = pathToFileURL(process.argv[1]).href;
    globalThis.marketRequests = [];
    process.on('exit', () => writeFileSync(${JSON.stringify(requests)}, JSON.stringify(marketRequests)));
    globalThis.fetch = async url => {
      marketRequests.push(url);
      if (url !== ${JSON.stringify(source)}) throw Error('Unexpected URL');
      return new Response(Buffer.from(${JSON.stringify(Buffer.from(response).toString('base64'))}, 'base64'));
    };
    registerHooks({ resolve(specifier, context, nextResolve) {
      if (context.parentURL === entry && specifier.startsWith('.')) {
        if (specifier === './markets.ts') return { url: ${JSON.stringify(`data:text/javascript,${encodeURIComponent(marketStub)}`)}, shortCircuit: true };
        return nextResolve(new URL(specifier, ${JSON.stringify(dataURL.href)}).href, context);
      }
      return nextResolve(specifier, context);
    }});`;
  const { status, stdout, stderr, error } = spawnSync(process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(preload)}`, 'scripts/data.ts'],
    { cwd: root, env: {}, encoding: 'utf8', timeout: 5000 });
  if (error) throw error;
  return { status, stdout, stderr, requests: JSON.parse(await readFile(requests, 'utf8')) as string[] };
}

async function fxOutput(bytes: Uint8Array, dates = fxDates) {
  return `BCE: ${dates.length} sesiones comunes, ${dates[0]} → ${dates.at(-1)}. SHA-256: ${await digest(bytes)}\n`;
}

it('the local command installs the FX ZIP and the six projections in a fresh checkout', async () => {
  const { root, fx } = await checkout();
  const result = await run(root);
  expect(result).toEqual({ status: 0, stdout: await fxOutput(history), stderr: '', requests: ['markets', source] });
  expect(await readFile(fx)).toEqual(Buffer.from(history));
  expect(await readdir(join(root, marketDir))).toEqual(keys.map(key => `${key}.json`).sort());
  expect(readMarketFiles(root)).toEqual(previous);
});

it('the local command preserves existing projections and still advances the FX history', async () => {
  const { root, fx } = await checkout();
  const dates = [...fxDates, '2026-12-30'];
  const latest = syntheticZip(dates);
  writeMarketFiles(root, previous);
  await writeFile(fx, history);
  expect(await run(root, latest)).toEqual({ status: 0, stdout: await fxOutput(latest, dates), stderr: '', requests: [source] });
  expect(await readFile(fx)).toEqual(Buffer.from(latest));
  expect(readMarketFiles(root)).toEqual(previous);
});

it.each([false, true])('the local command stops on damaged projections without modifying either edition (malformed file: %s)', async malformed => {
  const { root, fx } = await checkout();
  if (malformed) {
    writeMarketFiles(root, previous);
    await writeFile(join(root, marketDir, 'credit.json'), 'private corrupt content');
  } else {
    await mkdir(join(root, marketDir));
  }
  await writeFile(fx, history);
  const result = await run(root, syntheticZip([...fxDates, '2026-12-30']));
  expect(result).toMatchObject({ status: 1, stdout: '', requests: [] });
  expect(result.stderr.match(/^Error: .+$/gm)).toEqual([`Error: ${invalidEdition}`]);
  expect(result.stderr).not.toContain('private corrupt content');
  expect(await readFile(fx)).toEqual(Buffer.from(history));
  expect(await readdir(join(root, marketDir))).toEqual(malformed ? keys.map(key => `${key}.json`).sort() : []);
  if (malformed) expect(await readFile(join(root, marketDir, 'credit.json'), 'utf8')).toBe('private corrupt content');
});
