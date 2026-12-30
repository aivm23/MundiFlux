import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { syntheticZip } from './pilot-fixture.ts';
import { marketFixture } from './market-fixture.ts';
import { readMarketFiles, writeMarketFiles } from '../scripts/marketFiles.ts';
import * as sources from '../scripts/data.ts';
import { digest } from '../src/lib/ecb.ts';
import { editionId } from '../src/lib/updates.ts';
import * as differences from '../scripts/difference.ts';
import { dailyZip, quotes, recentXml } from './updates-fixture.ts';
import { daily, prepare, publishFromActions, release } from '../scripts/release.ts';
import { openArchive } from '../scripts/archive.ts';

vi.mock('../scripts/archive.ts', async importOriginal => ({
  ...await importOriginal<typeof import('../scripts/archive.ts')>(), openArchive: vi.fn()
}));

const cli = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ execFileSync: cli }));
const delay = vi.hoisted(() => vi.fn());
vi.mock('node:timers/promises', () => ({ setTimeout: delay }));

const sha = 'a'.repeat(40);
const fxTree = 'b'.repeat(40);
const mixedTree = 'c'.repeat(40);
const jointTree = 'd'.repeat(40);
const jointInputs = ['src/lib/treasury.ts', 'scripts/marketFiles.ts', 'scripts/edition.ts',
  ...['capital', 'liquidity'].flatMap(section => ['+page.svelte', '+page.server.ts'].map(name =>
    `src/routes/[lang=locale]/${section}/${name}`))];
const markets = Buffer.from(JSON.stringify(marketFixture()));
const jointId = (fx: string, input: Buffer) => hash('sha256', fx + '\n' + hash('sha256', input));
const stamp = '.svelte-kit/mundiflux-verified.json';
const lazyChunk = '_app/immutable/chunks/entry.A1.js';
const lazySource = 'export default [987654321];';
let staged: string;
let committed: string;
let mixedSource: string;
let tag: string;
const url = 'https://1234abcd.mundiflux.pages.dev';
const dates = ['2026-12-16', '2026-12-17'];
const original = syntheticZip(dates);
const newer = syntheticZip([...dates, '2026-12-18']);
const fridayZip = dailyZip('2026-12-18', '1.0000', quotes('1.0000'));
let recent: Uint8Array;
let reconciliations: number;
let payload: Record<string, string>;
let state: string;
let production: string;
let uploadHost: string;
let interrupted: string;
let changeAfterStart: boolean;
let loseStartResponse: boolean;
let deployId: number;
let lastSuccess: number;
const published = new Map<string, Map<string, string | Uint8Array<ArrayBuffer>>>();
let confirmed: string;
const past: { id: number; payload: typeof payload; url: string; state: string }[] = [];
const id = hash('sha256', original);
let root: string;
let onRun: ((cmd: string, cwd: string) => void) | undefined;
let onLookup: ((origin: string) => Response | void) | undefined;
let remote: string;
let releasedTag: string;
const commands: string[] = [];
let foreignSource: string;
let omitPolicy: boolean;
let stalePolicies: number;
let failed: string;
const events: string[] = [];
const assets = new Map<string, string | Uint8Array<ArrayBuffer>>();

function build(dir: string, bytes: Uint8Array) {
  let combined = hash('sha256', bytes);
  if (readdirSync(dir).includes('.mundiflux-base.json')) {
    const info = JSON.parse(readFileSync(join(dir, '.mundiflux-base.json'), 'utf8'));
    expect(info.id).toBe(combined);
    expect(info.first.date).toBe(dates[0]);
    expect(info.last.date).toBe(dates[1]);
  }
  if (readdirSync(dir).includes('static') && readdirSync(join(dir, 'static')).includes('updates.zip')) {
    const pack = readFileSync(join(dir, 'static/updates.zip'));
    combined = hash('sha256', combined + '\n' + hash('sha256', pack));
    mkdirSync(join(dir, 'build'), { recursive: true });
    writeFileSync(join(dir, 'build', 'updates-' + hash('sha256', pack) + '.zip'), pack);
  }
  const joint = existsSync(join(dir, 'src/lib/markets'));
  const marker = joint ? `<meta name="mundiflux-edition" content="${jointId(combined, readMarketFiles(dir))}"/>` : '';
  const pages = joint ? ['es', 'en'].flatMap(lang => [`${lang}/capital/index.html`, `${lang}/liquidity/index.html`,
    `${lang}/capital/__data.json`, `${lang}/fx/__data.json`]) : [];
  for (const file of [...pages, 'index.html', 'es/fx/index.html', 'en/fx/index.html', '404.html', '_headers',
    '_app/immutable/assets/data.zip', 'licencia.txt', 'avisos-terceros.txt', 'manrope-OFL.txt',
    'mundiflux.svg', 'aivm23-logo.svg', 'aivm23-logo-fondo-claro.svg']) {
    const content = file.endsWith('.zip') ? new Uint8Array(bytes) : file === '_headers' ? '/*\n  Content-Security-Policy: test\n'
      : file.includes('/capital/') ? `MundiFlux ${tag} · TIC`
      : file.includes('/liquidity/') ? `MundiFlux ${tag} · CMT`
      : marker + file + ' MundiFlux ' + tag + ' · MF11 <small>SHA-256: ' + combined + '</small>';
    const path = join(dir, 'build', file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
}

beforeEach(() => {
  tag = 'v0.1.0-beta.3';
  staged = committed = fxTree;
  mixedSource = '';
  root = mkdtempSync(join(tmpdir(), 'mundiflux-test-'));
  onRun = undefined;
  onLookup = undefined;
  vi.stubEnv('MUNDIFLUX_PAGES_HOST', undefined);
  uploadHost = 'mundiflux.pages.dev';
  production = url;
  reconciliations = 0;
  recent = recentXml([...dates, '2026-12-18']);
  interrupted = '';
  changeAfterStart = false;
  loseStartResponse = false;
  lastSuccess = deployId = 42;
  published.clear();
  published.set(url, new Map([['/es/fx/', 'beta.2']]));
  confirmed = url;
  past.length = 0;
  state = 'success';
  remote = sha;
  releasedTag = sha;
  commands.length = 0;
  failed = '';
  foreignSource = '';
  omitPolicy = false;
  stalePolicies = 0;
  delay.mockClear();
  events.length = 0;
  assets.clear();
  mkdirSync(join(root, '.svelte-kit'));
  mkdirSync(join(root, 'node_modules'));
  const previous = join(root, 'backup', 'v0.1.0-beta.2');
  mkdirSync(previous, { recursive: true });
  const archive = zipSync({ 'build/_app/immutable/assets/data.zip': original });
  writeFileSync(join(previous, 'MundiFlux-v0.1.0-beta.2.zip'), archive);
  payload = { version: 'v0.1.0-beta.2', archive_sha256: hash('sha256', archive) };
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: tag.slice(1) }));
  mkdirSync(join(root, 'src/lib'), { recursive: true });
  writeFileSync(join(root, 'src/lib/eurofxref-hist.zip'), original);
  build(root, original);
  cli.mockImplementation((cmd, args, opts) => {
    if (cmd === 'git') {
      if (args[0] === 'ls-tree') {
        const tree = args.at(-1);
        expect([fxTree, mixedTree, jointTree]).toContain(tree);
        const inputs = tree === jointTree ? jointInputs : [];
        return '100644 blob aa\tpackage.json\0' + '100644 blob bb\tsrc/lib/main.ts\0' +
          inputs.map(name => `100644 blob dd\t${name}\0`).join('') +
          (tree !== fxTree && mixedSource ? '100644 blob cc\t' + mixedSource + '\0' : '');
      }
      if (args[0] === 'cat-file' && args[2] === 'cc' && mixedSource.endsWith('.json')) return '{"label":"CHF"}';
      if (args[0] === 'cat-file') return args[2] === 'aa' ? JSON.stringify({ version: tag.slice(1), scripts: { test: 'vitest' } }) : 'staged';
      if (args[0] === 'ls-remote') return remote + '\trefs/heads/main\n' + releasedTag + '\trefs/tags/' + tag + '^{}\n';
      if (args[0] === 'write-tree') return staged;
      if (args[0] === 'rev-parse') return args[1].endsWith('^{tree}') ? committed : sha;
      return '';
    }
    if (cmd === 'pnpm') {
      commands.push(args.join(' '));
      if (opts.cwd !== root && args[0] === 'build') {
        if (readdirSync(opts.cwd).includes('.mundiflux-base.json')) {
          const snapshot = readFileSync(join(opts.cwd, '.mundiflux-base.json'));
          expect(opts.env?.MUNDIFLUX_ENDPOINTS_SHA256).toBe(hash('sha256', snapshot));
        }
        build(opts.cwd, readFileSync(join(opts.cwd, 'src/lib/eurofxref-hist.zip')));
      }
      onRun?.(args[0], opts.cwd);
      return '';
    }
    if (cmd === 'gh') {
      if (!opts.input) {
        const path = args.at(-1);
        const records = [{ id: deployId, payload, state, url: confirmed }, ...past];
        const status = /\/(\d+)\/statuses/.exec(path);
        if (status) {
          if (status[1] === '900') return JSON.stringify(interrupted === 'missing' ? [] : [{ state: interrupted }]);
          const current = records.find(r => r.id === Number(status[1]))!;
          const results = [{ state: current.state, log_url: current.url }];
          if (current.id < lastSuccess && current.state === 'success') results.unshift({ state: 'inactive', log_url: '' });
          return JSON.stringify(results.slice(0, Number(new URLSearchParams(path.split('?')[1]).get('per_page') ?? 30)));
        }
        const list = records.map(r => ({ ...r, sha: r.payload.version === tag ? sha : 'b'.repeat(40) }));
        return JSON.stringify(interrupted ? [{ id: 900 }, ...list] : list);
      }
      const data = JSON.parse(opts.input);
      events.push(data.state ?? 'create');
      if (!data.state) {
        expect(data).toMatchObject({ ref: sha, environment: 'production', auto_merge: false });
        past.unshift({ id: deployId++, payload, url: confirmed, state });
        payload = data.payload;
        confirmed = state = '';
      } else {
        expect(args.at(-3)).toContain('/' + deployId + '/statuses');
        state = data.state;
        if (state === 'in_progress' && loseStartResponse) throw Error('GitHub response lost');
        if (state === 'in_progress' && changeAfterStart) production = 'https://restored.mundiflux.pages.dev';
        if (state === 'success') {
          expect(data.log_url).toBe(production);
          lastSuccess = deployId;
          confirmed = data.log_url;
        }
      }
      return JSON.stringify({ id: deployId, sha, state: data.state });
    }
    expect(cmd).toBe('wrangler');
    if (args[1] === 'deployment') return JSON.stringify([...published.keys()].map((Deployment, index) => ({
      Deployment, Id: '12345678-1234-4321-8123-' + String(index).padStart(12, '0'), Branch: 'main',
      Source: Deployment === foreignSource ? 'ccccccc' :
        ([{ url: confirmed, payload }, ...past].find(r => r.url === Deployment)?.payload.version === tag ? sha.slice(0, 7) : 'bbbbbbb')
    })).reverse());
    expect(args).toContain(sha);
    expect(readFileSync(join(opts.cwd, 'build/es/fx/index.html'), 'utf8')).toContain(payload.edition ?? id);
    events.push('upload');
    production = 'https://upload-' + deployId + '.' + uploadHost;
    assets.clear();
    const dir = join(opts.cwd, 'build');
    for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
      if (statSync(join(dir, file)).isFile()) assets.set('/' + file.replace(/index\.html$/, ''), new Uint8Array(readFileSync(join(dir, file))));
    }
    published.set(production, new Map(assets));
    writeFileSync(opts.env.WRANGLER_OUTPUT_FILE_PATH, JSON.stringify({
      type: 'pages-deploy', pages_project: 'mundiflux', url: production
    }));
    return '';
  });
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    if (init?.cache === 'no-cache') {
      const { origin, pathname } = new URL(input);
      const at = origin === 'https://mundiflux.com' ? production : origin;
      return onLookup?.(origin) ?? new Response(published.get(at)?.get(pathname) ?? 'unknown production');
    }
    if (input === 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref.zip') {
      events.push('BCE');
      return new Response(new Uint8Array(fridayZip));
    }
    if (input === 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml') {
      reconciliations++;
      return new Response(new Uint8Array(recent));
    }
    const { origin, pathname: path } = new URL(input);
    const served = origin === 'https://mundiflux.com' ? assets : published.get(origin)!;
    const seen = served.get(path);
    events.push(path);
    const stale = path === '/pagina-inexistente' && stalePolicies > 0;
    if (stale) stalePolicies--;
    return new Response(seen ?? served.get('/404.html'), {
      status: failed === path ? 522 : seen ? 200 : 404,
      headers: !seen && omitPolicy ? {} : { 'Content-Security-Policy': stale ? 'previous' : 'test' }
    });
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(root, { recursive: true, force: true });
});

it('publishes only the tested, committed and pushed release, archiving every file first', async () => {
  prepare(root);
  await release(root, join(root, 'backup'));
  expect(events.slice(0, 3)).toEqual(['create', 'in_progress', 'upload']);
  expect(events).toContain('/en/fx/');
  expect(events).toContain('/_app/immutable/assets/data.zip');
  expect(events.at(-1)).toBe('success');
  const zip = readFileSync(join(root, 'backup', tag, 'MundiFlux-' + tag + '.zip'));
  const entries = unzipSync(zip);
  expect(Object.keys(entries)).toHaveLength(assets.size + 2);
  expect(JSON.parse(Buffer.from(entries['MF11.json']).toString())).toMatchObject({
    id, first: { date: dates[0] }, last: { date: dates[1] }
  });
  expect(assets.has('/MF11.json')).toBe(false);
});

it('does not deploy an unpushed tag even when main matches', async () => {
  prepare(root);
  releasedTag = 'b'.repeat(40);
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/etiqueta/);
  expect(events).toEqual([]);
});

it('tests the staged manifest even when Git hides an unstaged change', () => {
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: tag.slice(1), scripts: { test: 'true' } }));
  onRun = (cmd, cwd) => {
    expect(cwd).not.toBe(root);
    if (cmd === 'test') expect(JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).scripts.test).toBe('vitest');
  };
  prepare(root);
});

it('a transient edit after the checks cannot enter the staged build', () => {
  const live = join(root, 'src/lib/main.ts');
  writeFileSync(live, 'staged');
  onRun = (cmd, cwd) => {
    if (cmd === 'check') writeFileSync(live, 'temporary');
    if (cmd === 'build') {
      const built = readFileSync(join(cwd, 'src/lib/main.ts'), 'utf8');
      writeFileSync(live, 'staged');
      expect(built).toBe('staged');
    }
  };
  prepare(root);
});

it('requires the complete local test sequence to issue the proof', () => {
  prepare(root);
  expect(commands).toEqual(['test', 'check', 'build', 'exec playwright test --project=chromium']);
});

function watchRejection() {
  const output = (['log', 'warn', 'error'] as const).map(method =>
    vi.spyOn(console, method).mockImplementation(() => {}));
  const backup = join(root, 'backup');
  const copies = () => existsSync(backup) ? readdirSync(backup, { recursive: true }).sort() : undefined;
  const before = copies();
  const beforePayload = payload;
  cli.mockClear();
  vi.mocked(fetch).mockClear();
  commands.length = events.length = 0;
  return () => {
    for (const stream of output) expect(stream).not.toHaveBeenCalled();
    expect(cli.mock.calls.map(([cmd, [op]]) => [cmd, op])
      .filter(([cmd, op]) => cmd !== 'git' || op === 'ls-remote' || op === 'cat-file')).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    expect(commands).toEqual([]);
    expect(events).toEqual([]);
    expect(copies()).toEqual(before);
    expect(payload).toEqual(beforePayload);
  };
}

it.each([
  'src/routes/[lang=locale]/capital/+page.svelte',
  'src/routes/[lang=locale]/liquidity/+page.server.ts',
  'src/lib/tff-futures.csv',
  'src/lib/bop-ea21.json',
  'src/lib/liq_daily_2026.csv',
  'src/lib/treasury.ts',
  'src/lib/treasury-real-2026.csv',
  'src/lib/euro-rates-2026.json',
  'src/lib/bis-gli-usd.csv',
  'tic-local/slt_table4.txt'
])('refuses staged local-edition source %s and invalidates the previous verification', source => {
  prepare(root);
  const previousBuild = readFileSync(join(root, 'build/index.html'));
  staged = mixedTree;
  mixedSource = source;
  const assertUntouched = watchRejection();
  expect(() => prepare(root)).toThrow(new Error(`La edición local mixta no es publicable: ${source}.`));
  assertUntouched();
  expect(readdirSync(join(root, '.svelte-kit'))).toEqual([]);
  expect(readFileSync(join(root, 'build/index.html'))).toEqual(previousBuild);
});

it('allows a plain-text documentation file in an FX-only delivery', () => {
  staged = committed = mixedTree;
  mixedSource = 'docs/compatibility-example.txt';
  const before = readdirSync(join(root, 'backup'), { recursive: true });
  expect(prepare(root).tree).toBe(mixedTree);
  expect(commands).toEqual(['test', 'check', 'build', 'exec playwright test --project=chromium']);
  expect(existsSync(join(root, 'build', mixedSource))).toBe(false);
  expect(readdirSync(join(root, 'backup'), { recursive: true })).toEqual(before);
  expect(events).toEqual([]);
});

it.each(['src/config.json', 'scripts/fixtures/synthetic.json', 'src/lib/translations/en.json'])(
  'accepts ordinary FX source %s without publishing a standalone JSON file', async path => {
    staged = committed = mixedTree;
    mixedSource = path;
    onRun = (cmd, dir) => {
      if (cmd !== 'build') return;
      const input = readFileSync(join(dir, path), 'utf8');
      expect(JSON.parse(input)).toEqual({ label: 'CHF' });
      if (path.startsWith('src/')) {
        emitLazyChunk(cmd, dir);
        writeFileSync(join(dir, 'build', lazyChunk), `export default ${input};`);
      }
    };
    expect(prepare(root).tree).toBe(mixedTree);
    await release(root, join(root, 'backup'));
    expect(events.filter(event => !event.startsWith('/'))).toEqual(['create', 'in_progress', 'upload', 'success']);
    expect(assets.has('/' + path)).toBe(false);
    if (path.startsWith('src/')) {
      expect(Buffer.from(assets.get('/' + lazyChunk)!).toString()).toBe('export default {"label":"CHF"};');
    } else expect(assets.has('/' + lazyChunk)).toBe(false);
  });

function emitLazyChunk(cmd: string, dir: string) {
  if (cmd !== 'build') return;
  const chunk = join(dir, 'build', lazyChunk);
  mkdirSync(dirname(chunk), { recursive: true });
  writeFileSync(chunk, lazySource);
}

const committedCases = (['release', 'daily'] as const).flatMap(command =>
  ['src/lib/tff-futures.csv', 'src/lib/euro-rates-2026.json', 'src/lib/bis-gli-usd.csv']
    .map(source => ({ command, source })));

it.each(committedCases)('blocks $command on committed $source even with an old matching receipt', async ({ command, source }) => {
  const backup = join(root, 'backup');
  onRun = emitLazyChunk;
  prepare(root);
  if (command === 'daily') await release(root, backup);
  committed = mixedTree;
  mixedSource = source;
  // A previous publisher could accept this generic JS path and seal its bytes.
  const proofPath = join(root, stamp);
  const proof = JSON.stringify({ ...JSON.parse(readFileSync(proofPath, 'utf8')), tree: committed });
  writeFileSync(proofPath, proof);
  const assertUntouched = watchRejection();
  const attempt = command === 'release' ? release(root, backup) : daily(root, backup, friday);
  await expect(attempt).rejects.toMatchObject({ message: `La edición local mixta no es publicable: ${mixedSource}.` });
  assertUntouched();
  expect(readFileSync(proofPath, 'utf8')).toBe(proof);
  expect(readFileSync(join(root, 'build', lazyChunk), 'utf8')).toBe(lazySource);
});

it('verifies and publishes the same lazy chunk on the FX-only tree, including the daily edition', async () => {
  const backup = join(root, 'backup');
  onRun = emitLazyChunk;
  prepare(root);
  const proof = readFileSync(join(root, stamp), 'utf8');
  expect(JSON.parse(proof).tree).toBe(fxTree);
  await release(root, backup);
  expect(assets.get('/' + lazyChunk)).toEqual(new Uint8Array(Buffer.from(lazySource)));
  await daily(root, backup, friday);
  expect(events.filter(event => !event.startsWith('/'))).toEqual([
    'create', 'in_progress', 'upload', 'success', 'BCE', 'create', 'in_progress', 'upload', 'success'
  ]);
  expect(assets.get('/' + lazyChunk)).toEqual(new Uint8Array(Buffer.from(lazySource)));
  expect(readFileSync(join(root, stamp), 'utf8')).toBe(proof);
});

it('does not replace an existing backup or change the hosts', async () => {
  prepare(root);
  const path = join(root, 'backup', tag);
  mkdirSync(path);
  const zip = join(path, 'MundiFlux-' + tag + '.zip');
  writeFileSync(zip, 'protected');
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/sobrescribirá/);
  expect(readFileSync(zip, 'utf8')).toBe('protected');
  expect(events).toEqual([]);
});

it('rejects a linked version folder, even when it points to a valid copy', async () => {
  prepare(root);
  const dir = join(root, 'backup', tag);
  await release(root, join(root, 'backup'));
  events.length = 0;
  renameSync(dir, join(root, 'outside'));
  symlinkSync(join(root, 'outside'), dir, 'dir');
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/enlace/);
  expect(events).toEqual([]);
});

it.each(['release', 'daily'])('waits for the new CSP after %s without uploading twice', async command => {
  const backup = join(root, 'backup');
  prepare(root);
  if (command === 'daily') await release(root, backup);
  events.length = 0;
  stalePolicies = 2;
  if (command === 'daily') await daily(root, backup, friday);
  else await release(root, backup);
  expect(delay.mock.calls).toEqual([[5000], [5000]]);
  expect(events.filter(e => e === '/pagina-inexistente')).toHaveLength(3);
  expect(events.filter(e => !e.startsWith('/'))).toEqual([
    ...(command === 'daily' ? ['BCE'] : []), 'create', 'in_progress', 'upload', 'success'
  ]);
  expect(events).toContain('/en/fx/');
  expect(events.at(-1)).toBe('success');
});

const stylesheet = '_app/immutable/assets/DatePicker.D8wYu0Jy.css';

it.each([
  { operation: 'release', file: stylesheet, misses: 1, attempts: 2, error: '' },
  { operation: 'daily', file: stylesheet, misses: 1, attempts: 2, error: '' },
  { operation: 'daily', file: stylesheet, misses: 4, attempts: 4, error: `HTTP 404: /${stylesheet}` },
  { operation: 'release', file: 'en/fx/', misses: 1, attempts: 1, error: 'HTTP 404: /en/fx/' },
  { operation: 'release', file: stylesheet, misses: 1, attempts: 2, corrupt: true, error: `Contenido distinto: /${stylesheet}` }
])('checks $file after $operation: $misses missing responses, $attempts checks, $error',
  async ({ operation, file, misses, attempts, corrupt, error }) => {
    onRun = (cmd, cwd) => {
      if (cmd === 'build') writeFileSync(join(cwd, 'build', stylesheet), '.date { color: inherit; }');
    };
    const backup = join(root, 'backup');
    prepare(root);
    if (operation === 'daily') await release(root, backup);
    events.length = 0;
    const request = fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const response = await request(url, init);
      if (url !== `https://mundiflux.com/${file}`) return response;
      if (misses-- > 0) return new Response(null, { status: 404 });
      return corrupt ? new Response('wrong bytes') : response;
    });
    const publication = operation === 'daily' ? daily(root, backup, friday) : release(root, backup);
    if (error) await expect(publication).rejects.toThrow(new Error(error));
    else await publication;
    expect(delay.mock.calls).toEqual(Array(attempts - 1).fill([5000]));
    expect(events.filter(e => e === '/pagina-inexistente')).toHaveLength(attempts);
    expect(events.filter(e => e === '/' + file)).toHaveLength(attempts);
    expect(events.filter(e => !e.startsWith('/'))).toEqual([
      ...(operation === 'daily' ? ['BCE'] : []), 'create', 'in_progress', 'upload', error ? 'failure' : 'success'
    ]);
  });

it('preserves the CSP error when checking an already active release', async () => {
  prepare(root);
  const backup = join(root, 'backup');
  await release(root, backup);
  events.length = 0;
  omitPolicy = true;
  await expect(release(root, backup)).rejects.toMatchObject({
    message: 'Cabecera distinta: Content-Security-Policy'
  });
  expect(delay).not.toHaveBeenCalled();
  expect(events).toEqual(['/pagina-inexistente']);
});

it('requires the same security headers on the real 404 response', async () => {
  prepare(root);
  omitPolicy = true;
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/Content-Security-Policy.*pagina-inexistente/);
  expect(delay.mock.calls).toEqual([[5000], [5000], [5000]]);
  expect(events.filter(e => e === '/pagina-inexistente')).toHaveLength(4);
  expect(events.filter(e => e === 'upload')).toHaveLength(1);
  expect(events.at(-1)).toBe('failure');
  expect(events).not.toContain('success');
});

it('stops before remote changes if main no longer matches', async () => {
  prepare(root);
  remote = 'b'.repeat(40);
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/main/);
  expect(events).toEqual([]);
});

it('rejects a changed client after verification without contacting either host', async () => {
  prepare(root);
  writeFileSync(join(root, 'build/index.html'), 'changed');
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/verificada/);
  expect(events).toEqual([]);
});

it('records failure instead of success when a published file returns 522', async () => {
  prepare(root);
  failed = '/en/fx/';
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/522/);
  expect(delay).not.toHaveBeenCalled();
  expect(events.at(-1)).toBe('failure');
  expect(events).not.toContain('success');
});

it('checks the beta.2 archive before the first software release without an edition field', async () => {
  prepare(root);
  const backup = join(root, 'backup');
  const previous = join(backup, 'v0.1.0-beta.2', 'MundiFlux-v0.1.0-beta.2.zip');
  const saved = readFileSync(previous);
  writeFileSync(previous, 'damaged');
  await expect(release(root, backup)).rejects.toThrow('No coincide el respaldo de producción.');
  const wrong = zipSync({ 'build/_app/immutable/assets/data.zip': newer });
  writeFileSync(previous, wrong);
  payload.archive_sha256 = hash('sha256', wrong);
  await expect(release(root, backup)).rejects.toThrow('Usa el ZIP de la última edición publicada.');
  expect(events).toEqual([]);
  writeFileSync(previous, saved);
  payload.archive_sha256 = hash('sha256', saved);
  await release(root, backup);
  expect(payload).toMatchObject({ version: tag, edition: id });
  expect(readFileSync(previous)).toEqual(saved);
  expect(events.at(-1)).toBe('success');
});

async function initial() {
  prepare(root);
  await release(root, join(root, 'backup'));
  events.length = commands.length = 0;
}

const friday = new Date('2026-12-18T16:30Z');

function actions() {
  vi.stubEnv('MUNDIFLUX_SOFTWARE_SHA', undefined);
  const env = {
    GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'aivm23/MundiFlux', GITHUB_REF: 'refs/heads/main',
    GITHUB_SHA: sha, GITHUB_EVENT_NAME: 'workflow_dispatch', GH_TOKEN: 'gh-example',
    CLOUDFLARE_API_TOKEN: 'pages-example', CLOUDFLARE_ACCOUNT_ID: '1'.repeat(32),
    MUNDIFLUX_PAGES_HOST: 'mundiflux.pages.dev',
    MUNDIFLUX_KV_ACCOUNT_ID: '1'.repeat(32), MUNDIFLUX_KV_TOKEN: 'kv-example',
    MUNDIFLUX_STORAGE_EMAIL: 'test@example.invalid', MUNDIFLUX_STORAGE_PASSWORD: 'fake',
    SUPABASE_PROJECT_REF: 's'.repeat(20), CLOUDFLARE_KV_NAMESPACE_ID: '3'.repeat(32),
    MUNDIFLUX_ARCHIVE_TARGET: ['s'.repeat(20), '1'.repeat(32), '3'.repeat(32)].join(':'),
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake'
  };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const zip = readFileSync(join(root, 'backup', payload.version, `MundiFlux-${payload.version}.zip`));
  const store = new Map([[payload.archive_sha256, zip]]);
  const replica = new Map([[payload.archive_sha256, Buffer.from(zip)]]);
  rmSync(join(root, 'backup'), { recursive: true });
  rmSync(join(root, 'src/lib/eurofxref-hist.zip'));
  rmSync(join(root, 'build'), { recursive: true });
  const read = vi.fn(async (key: string) => {
    if (!store.has(key)) throw Error('Falta el respaldo.');
    return store.get(key)!;
  });
  type Save = Awaited<ReturnType<typeof openArchive>>['save'];
  const save = vi.fn<Save>(async (bytes, recovery) => {
    const key = hash('sha256', bytes);
    store.set(key, Buffer.from(bytes));
    replica.set(key, Buffer.from(bytes));
    events.push('archive');
    if (recovery) {
      const base = recovery.base && hash('sha256', recovery.base);
      for (const [provider, copies] of [['Supabase', store], ['Cloudflare KV', replica]] as const) {
        await recovery.verify(provider, copies.get(key)!, base ? copies.get(base) : undefined);
      }
    }
  });
  vi.mocked(openArchive).mockReset().mockResolvedValue({ read, save });
  return { store, replica, read, save, env };
}

it.each(['release', 'daily'])('blocks mixed Actions %s before Git or any provider can contact the network', async operation => {
  // The enclosing Actions job runs these tests at its own software revision.
  vi.stubEnv('MUNDIFLUX_SOFTWARE_SHA', 'f'.repeat(40));
  const { store, read, save } = actions();
  if (operation === 'daily') vi.stubEnv('GITHUB_EVENT_NAME', 'schedule');
  vi.stubEnv('GITHUB_PERSONAL_ACCESS_TOKEN', 'synthetic-ambient-token');
  vi.stubEnv('GITHUB_TOKEN', 'synthetic-github-token');
  committed = mixedTree;
  mixedSource = 'src/lib/tff-futures.csv';
  const assertUntouched = watchRejection();
  await expect(publishFromActions(root, operation, friday)).rejects.toThrow(
    new Error(`La edición local mixta no es publicable: ${mixedSource}.`));
  assertUntouched();
  expect(cli.mock.calls.some(([, args]) => args[0] === 'rev-parse' && args[1] === `${sha}^{tree}`)).toBe(true);
  expect(cli.mock.calls.some(([, args]) => args[0] === 'ls-tree' && args.at(-1) === committed)).toBe(true);
  for (const [, , { env: child }] of cli.mock.calls) {
    for (const key of ['GITHUB_PERSONAL_ACCESS_TOKEN', 'GITHUB_TOKEN', 'GH_TOKEN', 'CLOUDFLARE_API_TOKEN',
      'MUNDIFLUX_STORAGE_EMAIL', 'MUNDIFLUX_STORAGE_PASSWORD', 'MUNDIFLUX_KV_TOKEN',
      'MUNDIFLUX_ARCHIVE_TARGET', 'SUPABASE_PUBLISHABLE_KEY']) {
      expect(child[key]).toBeUndefined();
    }
  }
  expect(openArchive).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect([...store.keys()]).toEqual([payload.archive_sha256]);
  expect(deployId).toBe(42);
  expect(existsSync(join(root, 'src/lib/eurofxref-hist.zip'))).toBe(false);
  expect(existsSync(join(root, 'build'))).toBe(false);
  expect(existsSync(join(root, stamp))).toBe(false);
});

it.each([
  ['CLOUDFLARE_ACCOUNT_ID', '9'.repeat(32)], ['CLOUDFLARE_API_TOKEN', 'kv-example'],
  ['CLOUDFLARE_KV_NAMESPACE_ID', '8'.repeat(32)]
])('rejects an unconfirmed %s before any remote command', async (key, value) => {
  actions();
  vi.stubEnv(key, value);
  const actual = await vi.importActual<typeof import('../scripts/archive.ts')>('../scripts/archive.ts');
  vi.mocked(openArchive).mockImplementation(actual.openArchive);
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  cli.mockClear();
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow(
    'Configuración incompleta o inválida para el archivo de producción.');
  expect(fetch).not.toHaveBeenCalled();
  const remoteCalls = cli.mock.calls.filter(([tool, args]) => tool === 'gh' || tool === 'wrangler' ||
    (tool === 'git' && args[0] === 'ls-remote'));
  expect(remoteCalls.map(([tool, args]) => [tool, args[0]])).toEqual([]);
  expect(events).toEqual([]);
});

function threeSections() {
  staged = committed = jointTree;
  tag = 'v1.1.0';
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: tag.slice(1) }));
  return vi.spyOn(sources, 'acquireMarkets').mockResolvedValue(markets);
}

it.each(['src/lib/markets/futures.json', 'static/markets.json', 'src/lib/prices.csv', 'tic-local/slt_table1.txt'])(
  'rejects tracked data even in a complete three-section tree: %s', async file => {
    const acquire = threeSections();
    const { read, save } = actions();
    mixedSource = file;
    const untouched = watchRejection();
    await expect(publishFromActions(root, 'release', friday)).rejects.toThrow(
      new Error(`La edición local mixta no es publicable: ${file}.`));
    untouched();
    expect(acquire).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

it('never releases the local integrated beta', async () => {
  staged = committed = jointTree;
  const { read, save } = actions();
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow('La beta integrada no es publicable.');
  expect(read).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(events).toEqual([]);
});

it('builds all sections from the confirmed FX-only archive and seals private inputs before testing', async () => {
  const acquire = threeSections();
  const { store } = actions();
  onRun = (_cmd, dir) => expect(readMarketFiles(dir)).toEqual(markets);
  await publishFromActions(root, 'release', friday);
  expect(acquire.mock.calls).toEqual([[friday]]);
  const edition = jointId(id, markets);
  expect(payload).toEqual({ version: tag, edition, archive_sha256: payload.archive_sha256 });
  expect(JSON.parse(readFileSync(join(root, stamp), 'utf8'))).toMatchObject({ tree: jointTree, edition });
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['archive', 'create', 'in_progress', 'upload', 'success']);
  const saved = differences.restoreEdition(store.get(payload.archive_sha256)!);
  expect(saved.markets).toEqual(markets);
  expect(saved.files.size).toBe(assets.size);
  for (const lang of ['es', 'en']) {
    for (const section of ['fx', 'capital', 'liquidity']) expect(events).toContain(`/${lang}/${section}/`);
    expect(saved.files.get(`${lang}/fx/index.html`)!.toString()).toContain(`content="${edition}"`);
  }
  expect([...assets.keys()].filter(path => /markets|MF11|portfolio|balances/.test(path))).toEqual([]);
});

it('does not create a partial site when the first acquisition fails', async () => {
  const acquire = threeSections().mockRejectedValue(new Error('Unavailable market block: credit'));
  const { save } = actions();
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow('Unavailable market block: credit');
  expect(acquire).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(existsSync(join(root, 'src/lib/markets'))).toBe(false);
});

it.each(['en/liquidity/index.html', 'es/capital/__data.json', 'en/fx/index.html'])(
  'refuses a missing or inconsistent joint build output %s', path => {
    threeSections();
    writeMarketFiles(root, markets);
    onRun = (cmd, dir) => {
      if (cmd !== 'build') return;
      const file = join(dir, 'build', path);
      if (path.includes('/fx/')) writeFileSync(file, readFileSync(file, 'utf8').replace(jointId(id, markets), id));
      else rmSync(file);
    };
    expect(() => prepare(root)).toThrow(new Error(path.includes('/fx/')
      ? 'La versión o la edición no coincide con el HTML.' : `Falta ${path}.`));
    expect(existsSync(join(root, stamp))).toBe(false);
    expect(events).toEqual([]);
  });

function portfolioRevision() {
  const revision = marketFixture();
  revision.portfolio.data = revision.portfolio.data.replace('"assetsTenths":-10', '"assetsTenths":-11');
  return Buffer.from(JSON.stringify(revision));
}

it('restores each remote release and market-only delta with its own provider before creating a deployment', async () => {
  const acquire = threeSections();
  const { store, replica } = actions();
  const beforeClose = new Date('2026-12-18T12:00Z');
  const restore = vi.spyOn(differences, 'restoreEdition');
  const logs = vi.spyOn(console, 'log').mockImplementation(() => {});
  await publishFromActions(root, 'release', beforeClose);
  const base = payload.archive_sha256;
  for (const copies of [store, replica]) {
    expect(restore.mock.calls.some(([zip, source]) => zip === copies.get(base) && !source)).toBe(true);
  }
  acquire.mockResolvedValue(portfolioRevision());
  vi.stubEnv('GITHUB_EVENT_NAME', 'schedule');
  await publishFromActions(root, 'daily', beforeClose);
  const delta = payload.archive_sha256;
  expect(delta).not.toBe(base);
  for (const copies of [store, replica]) {
    expect(restore.mock.calls.some(([zip, source]) => zip === copies.get(delta) && source === copies.get(base))).toBe(true);
  }
  expect(logs.mock.calls.map(([line]) => line).filter(line => line.includes('restauración verificada'))).toEqual([
    'Supabase: restauración verificada (software).', 'Cloudflare KV: restauración verificada (software).',
    'Supabase: restauración verificada (base y diferencia).', 'Cloudflare KV: restauración verificada (base y diferencia).'
  ]);
  expect(events.filter(e => !e.startsWith('/'))).toEqual([
    'archive', 'create', 'in_progress', 'upload', 'success', 'archive', 'create', 'in_progress', 'upload', 'success'
  ]);
});

it.each(['Supabase', 'Cloudflare KV'])('blocks publication if %s cannot restore the private projections', async provider => {
  const acquire = threeSections();
  const { store, replica } = actions();
  const beforeClose = new Date('2026-12-18T12:00Z');
  await publishFromActions(root, 'release', beforeClose);
  const current = { ...payload };
  const count = deployId;
  const base = (provider === 'Supabase' ? store : replica).get(current.archive_sha256);
  const restore = differences.restoreEdition;
  vi.spyOn(differences, 'restoreEdition').mockImplementation((zip, source) => {
    const result = restore(zip, source);
    return source && source === base ? { ...result, markets } : result;
  });
  acquire.mockResolvedValue(portfolioRevision());
  events.length = 0;
  vi.stubEnv('GITHUB_EVENT_NAME', 'schedule');
  await expect(publishFromActions(root, 'daily', beforeClose)).rejects.toThrow('No se pudo restaurar markets.json.');
  expect(events).toEqual(['archive']);
  expect(deployId).toBe(count);
  expect(payload).toEqual(current);
});

it('publishes a market revision with no FX pack, restores it and skips an identical edition', async () => {
  const acquire = threeSections();
  const { store, read } = actions();
  const beforeClose = new Date('2026-12-18T12:00Z');
  await publishFromActions(root, 'release', beforeClose);
  const base = payload.archive_sha256;
  const revised = portfolioRevision();
  acquire.mockClear().mockResolvedValue(revised);
  vi.stubEnv('GITHUB_EVENT_NAME', 'schedule');
  vi.stubEnv('GITHUB_SHA', remote = 'e'.repeat(40));
  vi.stubEnv('GITHUB_WORKFLOW_SHA', remote);
  vi.stubEnv('MUNDIFLUX_SOFTWARE_SHA', sha);
  events.length = 0;
  await publishFromActions(root, 'daily', beforeClose);
  expect(acquire.mock.calls).toEqual([[beforeClose, markets]]);
  expect(payload).toMatchObject({ cutoff: dates[1], edition: jointId(id, revised) });
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['archive', 'create', 'in_progress', 'upload', 'success']);
  const delta = payload.archive_sha256;
  const restored = differences.restoreEdition(store.get(delta)!, store.get(base)!);
  expect(restored.markets).toEqual(revised);
  expect(restored.files.get('es/fx/index.html')!.toString()).toContain(`<small>SHA-256: ${id}</small>`);
  expect([...restored.files.keys()].filter(name => name.endsWith('.zip'))).toEqual(['_app/immutable/assets/data.zip']);
  const count = deployId;
  events.length = commands.length = 0;
  read.mockClear();
  await publishFromActions(root, 'daily', beforeClose);
  expect(read.mock.calls).toEqual([[delta], [base]]);
  expect(acquire.mock.calls.at(-1)).toEqual([beforeClose, revised]);
  expect([events, commands, deployId, payload.archive_sha256]).toEqual([[], [], count, delta]);
});

it('keeps a confirmed FX pack byte for byte when only a secondary source changes', async () => {
  const acquire = threeSections();
  const { store } = actions();
  await publishFromActions(root, 'release', friday);
  const base = store.get(payload.archive_sha256)!;
  await publishFromActions(root, 'daily', friday);
  const first = store.get(payload.archive_sha256)!;
  expect(unzipSync(first)['markets.json']).toBeUndefined();
  const copy = differences.restoreEdition(first, base);
  expect(copy.markets).toEqual(markets);
  const [name, pack] = [...copy.files].find(([path]) => path.startsWith('updates-'))!;
  const fx = await editionId(id, await digest(pack));
  expect(payload).toMatchObject({ cutoff: '2026-12-18', edition: jointId(fx, markets) });
  events.length = 0;
  const revised = portfolioRevision();
  acquire.mockResolvedValue(revised);
  await publishFromActions(root, 'daily', friday);
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['archive', 'create', 'in_progress', 'upload', 'success']);
  expect(payload).toMatchObject({ cutoff: '2026-12-18', edition: jointId(fx, revised) });
  const second = differences.restoreEdition(store.get(payload.archive_sha256)!, base);
  expect(second.markets).toEqual(revised);
  expect(second.files.get(name)).toEqual(pack);
  expect(second.files.get('en/fx/index.html')!.toString()).toContain(`<small>SHA-256: ${fx}</small>`);
});

it.each(['damaged', 'other edition', 'missing'])('stops before refreshing an invalid archived projection: %s', async fault => {
  const acquire = threeSections();
  const { store, save } = actions();
  await publishFromActions(root, 'release', friday);
  const files = unzipSync(store.get(payload.archive_sha256)!);
  if (fault === 'missing') delete files['markets.json'];
  else files['markets.json'] = fault === 'damaged' ? Buffer.from('{}') : portfolioRevision();
  const altered = Buffer.from(zipSync(files));
  payload.archive_sha256 = hash('sha256', altered);
  store.set(payload.archive_sha256, altered);
  const count = deployId;
  acquire.mockClear();
  save.mockClear();
  events.length = commands.length = 0;
  await expect(publishFromActions(root, 'daily', friday)).rejects.toThrow(fault === 'damaged'
    ? 'Edición de Capital y Liquidez no válida.' : 'La edición archivada no coincide con GitHub.');
  expect(acquire).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect([events, commands, deployId]).toEqual([[], [], count]);
});

it('checks the combined identity in the receipt before contacting production', async () => {
  threeSections();
  writeMarketFiles(root, markets);
  prepare(root);
  const receipt = join(root, stamp);
  writeFileSync(receipt, JSON.stringify({ ...JSON.parse(readFileSync(receipt, 'utf8')), edition: id }));
  const untouched = watchRejection();
  await expect(release(root, join(root, 'backup'))).rejects.toThrow('HEAD, la etiqueta y la entrega verificada deben coincidir.');
  untouched();
});

it('identifies the verified market-only revision at the same FX close after a rollback without publishing', async () => {
  const acquire = threeSections();
  const backup = join(root, 'backup');
  writeMarketFiles(root, markets);
  prepare(root);
  await release(root, backup);
  const before = production;
  acquire.mockResolvedValue(portfolioRevision());
  const now = new Date('2026-12-18T12:00Z');
  await daily(root, backup, now);
  const target = production;
  expect(before).not.toBe(target);
  selectProduction(before);
  const count = deployId;
  events.length = commands.length = 0;
  acquire.mockClear();
  await expect(daily(root, backup, now)).rejects.toThrow(`Para reactivar la edición con cierre BCE ${dates[1]} (${target},`);
  expect(events).toContain('/en/liquidity/');
  expect(events).toContain('/es/capital/');
  expect(events.every(path => path.startsWith('/'))).toBe(true);
  expect(acquire).not.toHaveBeenCalled();
  expect([commands, production, deployId]).toEqual([[], before, count]);
});

it('publishes only to the exact Pages host assigned after migration', async () => {
  actions();
  uploadHost = 'mundiflux-abc.pages.dev';
  vi.stubEnv('MUNDIFLUX_PAGES_HOST', uploadHost);
  confirmed = production = 'https://1234abcd.' + uploadHost;
  published.set(confirmed, published.get(url)!);
  published.delete(url);
  await publishFromActions(root, 'release', friday);
  expect(confirmed).toBe('https://upload-43.mundiflux-abc.pages.dev');
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['archive', 'create', 'in_progress', 'upload', 'success']);
});

it.each(['old record', 'foreign project', 'empty project'])('does not bootstrap Pages from an unconfirmed origin: %s', async fault => {
  const { read, save } = actions();
  if (fault === 'old record') vi.stubEnv('MUNDIFLUX_PAGES_HOST', 'mundiflux-abc.pages.dev');
  if (fault === 'foreign project') published.set('https://1.mundiflux-xyz.pages.dev', published.get(url)!);
  if (fault === 'empty project') published.clear();
  const message = fault === 'old record' ? 'Verifica la producción anterior en GitHub.' :
    fault === 'foreign project' ? 'Proyecto de Pages no confirmado.' : 'La producción de Pages ha cambiado.';
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow(message);
  expect(read).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(events).toEqual([]);
  expect(deployId).toBe(42);
});

it('does not attest an upload from another Pages host', async () => {
  actions();
  uploadHost = 'mundiflux-xyz.pages.dev';
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow('Entrega de Pages no confirmada.');
  expect(events).toEqual(['archive', 'create', 'in_progress', 'upload', 'failure']);
  expect(lastSuccess).toBe(42);
});

it('publishes verified software and then a daily edition from remote archives alone', async () => {
  const { store, read, env } = actions();
  vi.stubEnv('GITHUB_PERSONAL_ACCESS_TOKEN', 'synthetic-ambient-token');
  await publishFromActions(root, 'release', friday);
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['archive', 'create', 'in_progress', 'upload', 'success']);
  expect(payload.edition).toBe(id);
  const base = payload.archive_sha256;
  expect(store.has(base)).toBe(true);
  vi.stubEnv('GITHUB_EVENT_NAME', 'schedule');
  events.length = 0;
  await publishFromActions(root, 'daily', friday);
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['BCE', 'archive', 'create', 'in_progress', 'upload', 'success']);
  expect(payload.cutoff).toBe('2026-12-18');
  expect(differences.restoreDaily(store.get(payload.archive_sha256)!, store.get(base)!).size).toBe(assets.size);
  read.mockClear();
  events.length = 0;
  await publishFromActions(root, 'daily', friday);
  expect(events).toEqual([]);
  expect(read.mock.calls).toEqual([[payload.archive_sha256], [base]]);
  for (const [tool, , opts] of cli.mock.calls) {
    const child = opts.env ?? process.env;
    for (const key of ['MUNDIFLUX_STORAGE_EMAIL', 'MUNDIFLUX_STORAGE_PASSWORD', 'MUNDIFLUX_KV_TOKEN',
      'MUNDIFLUX_ARCHIVE_TARGET', 'SUPABASE_PUBLISHABLE_KEY']) expect(child[key]).toBeUndefined();
    expect('GITHUB_PERSONAL_ACCESS_TOKEN' in child).toBe(false);
    expect(child.GH_TOKEN).toBe(tool === 'gh' ? env.GH_TOKEN : undefined);
    expect(child.CLOUDFLARE_API_TOKEN).toBe(tool === 'wrangler' ? env.CLOUDFLARE_API_TOKEN : undefined);
  }
});

it('rejects an Actions release if the confirmed deployment changes during verification', async () => {
  const { store, save } = actions();
  const previous = payload.archive_sha256;
  onRun = cmd => {
    if (cmd === 'build') lastSuccess = ++deployId;
  };
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow('La producción de Pages ha cambiado.');
  expect(save).not.toHaveBeenCalled();
  expect([...store.keys()]).toEqual([previous]);
  expect(deployId).toBe(43);
  expect(confirmed).toBe(url);
  expect(events).toEqual([]);
});

it('rejects a stale job if main advanced while the remote copies were being checked', async () => {
  const { save } = actions();
  save.mockImplementationOnce(async () => { remote = 'b'.repeat(40); });
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow(/main/);
  expect(save).toHaveBeenCalledOnce();
  expect(events).toEqual([]);
  expect(deployId).toBe(42);
});

it('does not register a deployment or upload if either archive fails', async () => {
  const { save, store } = actions();
  save.mockRejectedValueOnce(Error('KV sin confirmar.'));
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow('KV sin confirmar.');
  expect(store.size).toBe(1);
  expect(events).toEqual([]);
  expect(deployId).toBe(42);
});

it.each([
  ['GITHUB_REPOSITORY', 'other/MundiFlux'], ['GITHUB_REF', 'refs/heads/other'],
  ['GITHUB_SHA', '9'.repeat(40)], ['GITHUB_EVENT_NAME', 'push'], ['GITHUB_EVENT_NAME', 'schedule'],
  ['CLOUDFLARE_API_TOKEN', ''], ['GH_TOKEN', ''],
  ['MUNDIFLUX_PAGES_HOST', ''], ['MUNDIFLUX_PAGES_HOST', 'mundiflux.pages.dev.example.org']
])('rejects an unauthorized software release before obtaining archive access: %s %s', async (key, value) => {
  actions();
  vi.stubEnv(key, value);
  await expect(publishFromActions(root, 'release', friday)).rejects.toThrow(/Actions/);
  expect(openArchive).not.toHaveBeenCalled();
  expect(events).toEqual([]);
});

it('rejects a scheduled daily run with a mismatched SHA before remote access', async () => {
  const { store, read, save } = actions();
  vi.stubEnv('GITHUB_EVENT_NAME', 'schedule');
  vi.stubEnv('GITHUB_SHA', '9'.repeat(40));
  const before = new Map([...store].map(([key, bytes]) => [key, Buffer.from(bytes)]));
  const assertUntouched = watchRejection();

  await expect(publishFromActions(root, 'daily', friday)).rejects.toMatchObject({
    message: 'La ejecución de producción de GitHub Actions no está autorizada.'
  });

  assertUntouched();
  expect(cli.mock.calls.map(([cmd, [op]]) => [cmd, op])).toEqual([['git', 'rev-parse']]);
  expect(openArchive).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(store).toEqual(before);
  expect(deployId).toBe(42);
});

it('moves the publisher and its recovery pair without a development ZIP or a scheduler', async () => {
  const store = join(root, 'private backups');
  renameSync(join(root, 'backup'), store);
  vi.stubEnv('MUNDIFLUX_BACKUP_DIR', store);
  prepare(root);
  await release(root);
  expect(events.at(-1)).toBe('success');

  const runner = join(root, 'other checkout');
  mkdirSync(join(runner, 'node_modules'), { recursive: true });
  writeFileSync(join(runner, 'package.json'), readFileSync(join(root, 'package.json')));
  events.length = commands.length = 0;
  await daily(runner, undefined, friday);
  expect(events.filter(event => !event.startsWith('/'))).toEqual(['BCE', 'create', 'in_progress', 'upload', 'success']);
  expect(payload.cutoff).toBe('2026-12-18');
  const copies = readdirSync(store);
  expect(copies).toContain(tag);
  expect(copies).toContain(tag + '-2026-12-18-' + payload.archive_sha256);

  const relocated = join(root, 'moved store');
  renameSync(store, relocated);
  vi.stubEnv('MUNDIFLUX_BACKUP_DIR', relocated);
  events.length = commands.length = 0;
  const count = deployId;
  await daily(runner, undefined, friday);
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(deployId).toBe(count);
  expect(reconciliations).toBe(1);
  expect(readdirSync(relocated)).toEqual(copies);
  expect(readdirSync(runner).sort()).toEqual(['node_modules', 'package.json']);
});

it('keeps the original backup directory when no location is set', async () => {
  vi.stubEnv('HOME', root);
  vi.stubEnv('MUNDIFLUX_BACKUP_DIR', undefined);
  const dir = join(root, 'Nextcloud/Proyectos/MundiFlux/Produccion');
  mkdirSync(dirname(dir), { recursive: true });
  renameSync(join(root, 'backup'), dir);
  prepare(root);
  await release(root);
  expect(events.at(-1)).toBe('success');
  events.length = 0;
  await daily(root, undefined, new Date('2026-12-18T12:00Z'));
  expect(events).toEqual([]);
  expect(readdirSync(dir)).toContain(tag);
});

it.each(['', 'relative'])('does not silently use a default for an invalid backup path %j', async path => {
  vi.stubEnv('MUNDIFLUX_BACKUP_DIR', path);
  const message = 'MUNDIFLUX_BACKUP_DIR debe ser una ruta absoluta.';
  await expect(daily(root, undefined, friday)).rejects.toThrow(message);
  await expect(release(root)).rejects.toThrow(message);
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(readdirSync(join(root, 'backup'))).toEqual(['v0.1.0-beta.2']);
});

it('publishes one new edition under the same code tag and never republishes unchanged data', async () => {
  await initial();
  const before = readFileSync(join(root, '.svelte-kit/mundiflux-verified.json'));
  const backup = join(root, 'backup');
  const path = join(backup, tag, 'MundiFlux-' + tag + '.zip');
  const saved = readFileSync(path);
  await daily(root, backup, friday);
  expect(events.slice(0, 4)).toEqual(['BCE', 'create', 'in_progress', 'upload']);
  expect(events.at(-1)).toBe('success');
  expect(commands).toEqual(['test', 'check', 'build', 'exec playwright test --project=chromium']);
  const name = tag + '-2026-12-18-' + payload.archive_sha256;
  const zip = readFileSync(join(backup, name, 'MundiFlux-' + name + '.zip'));
  const files = differences.restoreDaily(zip, saved);
  const filename = [...files.keys()].find(k => /^updates-[a-f0-9]{64}\.zip$/.test(k))!;
  const pack = files.get(filename)!;
  expect(filename).toBe('updates-' + await digest(pack) + '.zip');
  expect(payload).toEqual({ version: tag, archive_sha256: hash('sha256', zip),
    cutoff: '2026-12-18', edition: await editionId(id, await digest(pack)) });
  expect(unzipSync(zip)['build/_app/immutable/assets/data.zip']).toBeUndefined();
  expect(files.get('_app/immutable/assets/data.zip')).toEqual(Buffer.from(original));
  expect(Object.values(unzipSync(pack))).toEqual([fridayZip]);
  expect(assets.get('/' + filename)).toEqual(new Uint8Array(pack));
  expect(assets.has('/updates.zip')).toBe(false);
  expect(readFileSync(path)).toEqual(saved);
  expect(readFileSync(join(root, 'src/lib/eurofxref-hist.zip'))).toEqual(Buffer.from(original));
  expect(readFileSync(join(root, '.svelte-kit/mundiflux-verified.json'))).toEqual(before);
  expect(readFileSync(join(root, 'build/es/fx/index.html'), 'utf8')).toContain(id);
  events.length = commands.length = 0;
  await daily(root, backup, friday);
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(reconciliations).toBe(1);
  writeFileSync(path, 'damaged');
  await expect(daily(root, backup, friday)).rejects.toThrow('No coincide la base del respaldo diario.');
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
});

it('requires the fixed software ZIP to still exist on disk after the daily build', async () => {
  await initial();
  const backup = join(root, 'backup');
  const path = join(backup, tag, 'MundiFlux-' + tag + '.zip');
  onRun = cmd => { if (cmd === 'build') renameSync(path, path + '.moved'); };
  await expect(daily(root, backup, friday)).rejects.toMatchObject({ code: 'ENOENT' });
  expect(events).toEqual(['BCE']);
  expect(state).toBe('success');
});

it('refuses to upload if the fixed ZIP changes during final confirmation', async () => {
  await initial();
  const backup = join(root, 'backup');
  const path = join(backup, tag, 'MundiFlux-' + tag + '.zip');
  onLookup = () => { if (state === 'in_progress') writeFileSync(path, 'changed'); };
  await expect(daily(root, backup, friday)).rejects.toThrow('No coincide la base del respaldo diario.');
  expect(events).toEqual(['BCE', 'create', 'in_progress', 'failure']);
  expect(readFileSync(path, 'utf8')).toBe('changed');
});

it('does not overwrite a rollback that happens during the final disk recovery', async () => {
  await initial();
  const real = differences.restoreEdition;
  const recovery = vi.spyOn(differences, 'restoreEdition').mockImplementation((zip, base) => {
    const restored = real(zip, base);
    if (state === 'in_progress') production = url;
    return restored;
  });
  try {
    await expect(daily(root, join(root, 'backup'), friday)).rejects.toThrow('La producción de Pages ha cambiado.');
    expect(production).toBe(url);
    expect(events).toEqual(['BCE', 'create', 'in_progress', 'failure']);
  } finally {
    recovery.mockRestore();
  }
});

it('blocks a daily ZIP if the recent feed revises the previous session or differs on the new one', async () => {
  await initial();
  const backup = join(root, 'backup');
  recent = recentXml([...dates, '2026-12-18'], '0.9900');
  await expect(daily(root, backup, friday)).rejects.toThrow('Fuentes del BCE en desacuerdo: CHF, 2026-12-18.');
  recent = recentXml([...dates, '2026-12-18'], '1.0000', '0.9800');
  await expect(daily(root, backup, friday)).rejects.toThrow('Revisión en cuarentena: CHF, 2026-12-17, 1.0000 → 0.9800.');
  expect(events).toEqual(['BCE', 'BCE']);
  expect(commands).toEqual([]);
});

it('verifies the previous dated ZIP only when the digest directory is absent', async () => {
  const backup = join(root, 'backup');
  const cutoff = '2026-12-18';
  const key = tag + '-' + cutoff;
  const archive = zipSync({ 'build/_app/immutable/assets/data.zip': newer });
  const digest = hash('sha256', archive);
  payload = { version: tag, cutoff, archive_sha256: digest, edition: hash('sha256', newer) };
  const legacy = join(backup, key, 'MundiFlux-' + key + '.zip');
  mkdirSync(dirname(legacy));
  writeFileSync(legacy, archive);
  await daily(root, backup, friday);
  expect(readFileSync(legacy)).toEqual(Buffer.from(archive));

  writeFileSync(legacy, 'damaged');
  await expect(daily(root, backup, friday)).rejects.toThrow('No coincide el respaldo de producción.');
  writeFileSync(legacy, archive);
  const current = key + '-' + digest;
  mkdirSync(join(backup, current));
  writeFileSync(join(backup, current, 'MundiFlux-' + current + '.zip'), 'damaged');
  await expect(daily(root, backup, friday)).rejects.toThrow('No coincide el respaldo de producción.');
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
});

it('does not turn a full dated archive into the fixed software base for the next day', async () => {
  await initial();
  const backup = join(root, 'backup');
  const fixed = readFileSync(join(backup, tag, 'MundiFlux-' + tag + '.zip'));
  const entries = unzipSync(fixed);
  delete entries['MF11.json'];
  const dated = zipSync(entries);
  const key = tag + '-' + dates[1];
  const path = join(backup, key, 'MundiFlux-' + key + '.zip');
  mkdirSync(dirname(path));
  writeFileSync(path, dated);
  payload = { ...payload, cutoff: dates[1], archive_sha256: hash('sha256', dated) };
  expect(payload.archive_sha256).not.toBe(hash('sha256', fixed));

  await expect(daily(root, backup, friday)).rejects.toThrow('Publica primero una versión de software con la edición diaria completa.');
  expect(events).toEqual(['BCE']);
  expect(reconciliations).toBe(0);
  expect(commands).toEqual([]);
  expect(readFileSync(path)).toEqual(Buffer.from(dated));
  expect(readdirSync(backup).sort()).toEqual(['v0.1.0-beta.2', tag, key]);
});

it('uses a complete legacy dated ZIP for an Actions software release, not as a delta base', async () => {
  await initial();
  const { store, read } = actions();
  const entries = unzipSync(store.get(payload.archive_sha256)!);
  delete entries['MF11.json'];
  const dated = Buffer.from(zipSync(entries));
  const digest = hash('sha256', dated);
  store.clear();
  store.set(digest, dated);
  payload = { ...payload, cutoff: dates[1], archive_sha256: digest };
  await expect(publishFromActions(root, 'daily', friday)).rejects.toThrow('Publica primero una versión de software con la edición diaria completa.');
  expect(events).toEqual(['BCE']);
  expect(store.size).toBe(1);
  events.length = 0;
  tag = 'v0.1.0-beta.4';
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: tag.slice(1) }));
  await publishFromActions(root, 'release', friday);
  expect(read.mock.calls).toEqual([[digest], [digest]]);
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['archive', 'create', 'in_progress', 'upload', 'success']);
  expect(payload).toMatchObject({ version: tag, edition: id });
  expect(store.get(digest)).toEqual(dated);
  expect(unzipSync(store.get(payload.archive_sha256)!)['BASE.sha256']).toBeUndefined();
});

it('prevents a software release from restoring stale data after a daily update', async () => {
  await initial();
  const backup = join(root, 'backup');
  await daily(root, backup, friday);
  events.length = 0;
  await expect(release(root, backup)).rejects.toThrow('Usa el ZIP de la última edición publicada.');
  expect(events).toEqual([]);
});

it('prepares software with the active pack, never silently dropping the development copy', async () => {
  await initial();
  await daily(root, join(root, 'backup'), friday);
  const filename = [...assets.keys()].find(path => path.startsWith('/updates-'))!.slice(1);
  const data = assets.get('/' + filename)!;
  mkdirSync(join(root, 'static'));
  writeFileSync(join(root, 'static', filename), data);
  const fromDev = prepare(root);
  expect(fromDev.edition).toBe(payload.edition);
  expect(fromDev.files.get(filename)).toEqual(Buffer.from(data));
  renameSync(join(root, 'static', filename), join(root, 'static/updates.zip'));
  const fromWeb = prepare(root);
  expect(fromWeb.edition).toBe(fromDev.edition);
  expect(fromWeb.files).toEqual(fromDev.files);
  expect(fromWeb.files.has('updates.zip')).toBe(false);
});

it('refuses to use an unconfirmed deployment or a changed backup as the baseline', async () => {
  await initial();
  const dir = join(root, 'backup');
  state = 'in_progress';
  await expect(daily(root, dir, friday)).rejects.toThrow('Verifica la producción anterior en GitHub.');
  state = 'success';
  writeFileSync(join(dir, tag, 'MundiFlux-' + tag + '.zip'), 'damaged');
  await expect(daily(root, dir, friday)).rejects.toThrow('No coincide el respaldo de producción.');
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
});

it('does not promote an edition if Pages changed since the confirmed GitHub deployment', async () => {
  await initial();
  onRun = () => { production = 'https://different.mundiflux.pages.dev'; };
  await expect(daily(root, join(root, 'backup'), friday)).rejects.toThrow('La producción de Pages ha cambiado.');
  expect(events).toEqual(['BCE']);
});

it.each(['failure', 'missing'])('recovers from a pre-upload attempt (%s) only while Pages matches', async attempt => {
  interrupted = attempt;
  await initial();
  expect(payload.version).toBe(tag);
  const backup = join(root, 'backup');
  interrupted = attempt;
  await daily(root, backup, friday);
  expect(events.filter(e => e === 'upload')).toHaveLength(1);
  expect(events.at(-1)).toBe('success');
  events.length = 0;
  interrupted = attempt;
  production = 'https://unconfirmed.mundiflux.pages.dev';
  await expect(daily(root, backup, friday)).rejects.toThrow('La producción de Pages ha cambiado.');
  expect(events).toEqual([]);
});

it('does not upload after Pages changes while registering the deployment in GitHub', async () => {
  await initial();
  changeAfterStart = true;
  await expect(daily(root, join(root, 'backup'), friday)).rejects.toThrow('La producción de Pages ha cambiado.');
  expect(events).toEqual(['BCE', 'create', 'in_progress', 'failure']);
});

it('records a lost start response as a failure and can still use the live success', async () => {
  await initial();
  const before = production;
  loseStartResponse = true;
  await expect(daily(root, join(root, 'backup'), friday)).rejects.toThrow('GitHub response lost');
  expect(events).toEqual(['BCE', 'create', 'in_progress', 'failure']);
  expect(production).toBe(before);
  loseStartResponse = false;
  events.length = 0;
  await daily(root, join(root, 'backup'), friday);
  expect(production).not.toBe(before);
  expect(events.at(-1)).toBe('success');
});

function expectSiteReadsOnly() {
  const paths = [...assets.keys()].filter(path => path !== '/_headers')
    .flatMap(path => path === '/404.html' ? ['/pagina-inexistente', '/es/fx/recurso-ausente.js'] : [path]);
  expect(events.toSorted()).toEqual(paths.sort());
  events.length = 0;
}

it('still checks the live site when the verified software release is already active', async () => {
  await initial();
  failed = '/en/fx/';
  await expect(release(root, join(root, 'backup'))).rejects.toThrow('HTTP 522: /en/fx/');
  expect(events.at(-1)).toBe(failed);
  expect(events.every(event => event.startsWith('/'))).toBe(true);
});

it('does not upload the same verified software twice or lock out the next daily update', async () => {
  await initial();
  const backup = join(root, 'backup');
  const before = production;
  const count = deployId;
  await release(root, backup);
  expectSiteReadsOnly();
  expect(deployId).toBe(count);
  expect(production).toBe(before);
  await daily(root, backup, friday);
  expect(events.slice(0, 4)).toEqual(['BCE', 'create', 'in_progress', 'upload']);
  expect(events.at(-1)).toBe('success');
});

function selectProduction(origin: string) {
  production = origin;
  assets.clear();
  for (const [name, bytes] of published.get(origin)!) assets.set(name, bytes);
}

async function rolledBackDaily() {
  await initial();
  const before = production;
  const backup = join(root, 'backup');
  await daily(root, backup, friday);
  const target = production;
  expect(target).not.toBe(before);
  expect(past[0].id).not.toBe(deployId);
  selectProduction(before);
  expect([...assets.keys()].some(name => name.startsWith('/updates'))).toBe(false);
  events.length = commands.length = 0;
  return { before, target, backup };
}

it('verifies the existing daily deployment for reactivation and resumes without a duplicate after rollback', async () => {
  const { before, target, backup } = await rolledBackDaily();
  const count = deployId;
  const copies = readdirSync(backup);
  await release(root, backup);
  expectSiteReadsOnly();
  expect(production).toBe(before);
  await expect(daily(root, backup, friday)).rejects.toThrow(
    `Pages sirve ${before}. Para reactivar BCE 2026-12-18 (${target}, 12345678-1234-4321-8123-000000000002), ` +
    'comprueba que la activa no cambió y usa Workers & Pages → mundiflux → Deployments → All deployments → ⋯ → Rollback to this deployment. Después ejecuta pnpm run daily.'
  );
  expect(production).toBe(before);
  expect(events).toContain('/en/fx/');
  expect(events.some(path => path.startsWith('/updates-'))).toBe(true);
  selectProduction(target);
  expectSiteReadsOnly();
  await daily(root, backup, friday);
  expect(events).toEqual([]);
  expect(production).toBe(target);
  expect(commands).toEqual([]);
  expect(reconciliations).toBe(1);
  expect(deployId).toBe(count);
  expect(readdirSync(backup)).toEqual(copies);
});

it('does not recommend reactivating a damaged daily site or its damaged backup', async () => {
  const { before, target, backup } = await rolledBackDaily();
  published.get(target)!.set('/en/fx/', 'wrong edition');
  await expect(daily(root, backup, friday)).rejects.toThrow('Contenido distinto: /en/fx/');
  expect(events.every(path => path.startsWith('/'))).toBe(true);
  events.length = 0;
  const name = tag + '-2026-12-18-' + payload.archive_sha256;
  writeFileSync(join(backup, name, 'MundiFlux-' + name + '.zip'), 'damaged');
  await expect(daily(root, backup, friday)).rejects.toThrow('No coincide el respaldo de producción.');
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(production).toBe(before);
});

it('neither recommends nor duplicates a matching URL without a successful deployment record', async () => {
  const { before, backup } = await rolledBackDaily();
  state = 'failure';
  const count = deployId;
  const copies = readdirSync(backup);
  await expect(daily(root, backup, friday)).rejects.toThrow('La entrega ya existe en Pages.');
  expect(events).toEqual(['BCE']);
  expect(production).toBe(before);
  expect(deployId).toBe(count);
  expect(readdirSync(backup)).toEqual(copies);
});

it.each([404, 503])('reports a historical Pages HTTP %s without losing a unique confirmed match', async status => {
  await initial();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    onLookup = origin => { if (origin === url) return new Response(null, { status }); };
    await daily(root, join(root, 'backup'), friday);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(url + '/es/fx/'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('HTTP ' + status));
    expect(events.filter(event => event === 'upload')).toHaveLength(1);
    expect(events.at(-1)).toBe('success');
  } finally {
    warn.mockRestore();
  }
});

async function repeatedSoftware() {
  await initial();
  const earlier = production;
  past.unshift({ id: deployId++, payload: { ...payload }, state, url: earlier });
  lastSuccess = deployId;
  confirmed = production = 'https://duplicate.mundiflux.pages.dev';
  published.set(production, new Map(assets));
  expect(published.get(earlier)).toEqual(published.get(production));
  return earlier;
}

it.each(['newest', 'restored'])('can release new software over proven legacy copies with the %s URL active', async active => {
  const earlier = await repeatedSoftware();
  if (active === 'restored') selectProduction(earlier);
  const backup = join(root, 'backup');
  const archive = join(backup, tag, 'MundiFlux-' + tag + '.zip');
  const legacy = unzipSync(readFileSync(archive));
  delete legacy['MF11.json'];
  const saved = zipSync(legacy);
  writeFileSync(archive, saved);
  const checksum = hash('sha256', saved);
  writeFileSync(archive + '.sha256', checksum + '  MundiFlux-' + tag + '.zip\n');
  for (const data of [payload, past[0].payload]) {
    delete data.edition;
    data.archive_sha256 = checksum;
  }
  tag = 'v0.1.0-beta.4';
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: tag.slice(1) }));
  prepare(root);
  const count = deployId;
  await release(root, backup);
  expect(events.filter(event => !event.startsWith('/'))).toEqual(['create', 'in_progress', 'upload', 'success']);
  expect(deployId).toBe(count + 1);
  expect(payload).toMatchObject({ version: tag, edition: id });
  expect(readFileSync(archive)).toEqual(Buffer.from(saved));
  expect(assets.get('/es/fx/')).toEqual(new Uint8Array(readFileSync(join(root, 'build/es/fx/index.html'))));
});

it('reports a Pages rollback before reading an unavailable archive from the newer deployment', async () => {
  await initial();
  selectProduction(url);
  const { read, save } = actions();
  read.mockRejectedValue(Error('Archivo inaccesible.'));
  await expect(publishFromActions(root, 'daily', friday)).rejects.toThrow(
    'Pages sirve una versión anterior. Concilia la reversión antes de publicar.');
  expect(read).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(events).toEqual([]);
});

it('restores an equivalent software archive on a clean Actions runner before comparing every origin', async () => {
  const earlier = await repeatedSoftware();
  const previous = payload.archive_sha256;
  const { read, store } = actions();
  const checked = new Set<string>();
  onLookup = origin => { checked.add(origin); };
  const duplicate = production;
  await publishFromActions(root, 'daily', friday);
  expect(read.mock.calls).toEqual([[previous]]);
  expect(checked.has(earlier) && checked.has(duplicate)).toBe(true);
  expect(events.filter(e => !e.startsWith('/'))).toEqual(['BCE', 'archive', 'create', 'in_progress', 'upload', 'success']);
  expect(payload.cutoff).toBe('2026-12-18');
  expect(differences.restoreDaily(store.get(payload.archive_sha256)!, store.get(previous)!).size).toBe(assets.size);
});

it('keeps a repeated software release idempotent and permits the next distinct daily update', async () => {
  const earlier = await repeatedSoftware();
  selectProduction(earlier);
  const backup = join(root, 'backup');
  const count = deployId;
  await release(root, backup);
  expect(events.every(path => path.startsWith('/'))).toBe(true);
  expect(production).toBe(earlier);
  expect(deployId).toBe(count);
  await daily(root, backup, friday);
  expect(deployId).toBe(count + 1);
  expect(events.filter(event => !event.startsWith('/'))).toEqual(['BCE', 'create', 'in_progress', 'upload', 'success']);
  expect(payload.cutoff).toBe('2026-12-18');
});

it.each(['record', 'archive', 'English page', 'domain', 'source'])('names both URLs and stops when a matching %s disagrees', async fault => {
  const earlier = await repeatedSoftware();
  const before = production;
  const backup = join(root, 'backup');
  const copies = readdirSync(backup);
  if (fault === 'record') past[0].payload.archive_sha256 = '0'.repeat(64);
  if (fault === 'archive') writeFileSync(join(backup, tag, 'MundiFlux-' + tag + '.zip'), 'broken');
  if (fault === 'English page') published.get(earlier)!.set('/en/fx/', 'other');
  if (fault === 'domain') assets.set('/en/fx/', 'other');
  if (fault === 'source') foreignSource = earlier;
  const count = deployId;
  await expect(daily(root, backup, friday)).rejects.toThrow(
    'No se pudo confirmar la edición pública de Pages. Comprueba estas URL: ' + [earlier, before].sort().join(', '));
  expect(events.every(path => path.startsWith('/'))).toBe(true);
  expect(production).toBe(before);
  expect(deployId).toBe(count);
  expect(readdirSync(backup)).toEqual(copies);
  expect(commands).toEqual([]);
});

it.each(['newest', 'restored'])('never substitutes a duplicate for an unavailable %s Pages deployment', async active => {
  const earlier = await repeatedSoftware();
  const backup = join(root, 'backup');
  if (active === 'restored') production = earlier;
  const before = production;
  const records = deployId;
  const copies = readdirSync(backup);
  events.length = commands.length = 0;
  onLookup = origin => { if (origin === before) return new Response(null, { status: 503 }); };
  await expect(daily(root, backup, friday)).rejects.toThrow('No se pudo confirmar la edición pública de Pages.');
  expect(production).toBe(before);
  expect(deployId).toBe(records);
  expect(readdirSync(backup)).toEqual(copies);
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(reconciliations).toBe(0);
});

it('does not release against a reachable copy whose HTML contradicts its GitHub version', async () => {
  await initial();
  published.set(url, new Map(assets));
  const before = production;
  onLookup = origin => { if (origin === before) return new Response(null, { status: 503 }); };
  await expect(release(root, join(root, 'backup'))).rejects.toThrow('No se pudo confirmar la edición pública de Pages.');
  expect(events).toEqual([]);
  expect(production).toBe(before);
});

it('skips an unavailable earlier edition of the same software only with a confirmed identity', async () => {
  await initial();
  const backup = join(root, 'backup');
  const earlier = production;
  await daily(root, backup, friday);
  events.length = commands.length = 0;
  onLookup = origin => { if (origin === earlier) return new Response(null, { status: 503 }); };
  await daily(root, backup, friday);
  past[0].state = 'failure';
  await expect(daily(root, backup, friday)).rejects.toThrow('No se pudo confirmar la edición pública de Pages.');
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(reconciliations).toBe(1);
});

it('still aborts if the public domain itself is unavailable', async () => {
  await initial();
  onLookup = origin => { if (origin === 'https://mundiflux.com') return new Response(null, { status: 503 }); };
  await expect(daily(root, join(root, 'backup'), friday)).rejects.toThrow('No se pudo confirmar la edición pública de Pages.');
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
});

it('does not upload over a rollback while the final deployment scan is pending', async () => {
  await initial();
  let sampled = false;
  onLookup = origin => {
    if (state !== 'in_progress') return;
    if (origin === 'https://mundiflux.com') sampled = true;
    else if (sampled) production = url;
  };
  await expect(daily(root, join(root, 'backup'), friday)).rejects.toThrow('La producción de Pages ha cambiado.');
  expect(production).toBe(url);
  expect(events).toEqual(['BCE', 'create', 'in_progress', 'failure']);
});

it('rejects indistinguishable production deployments instead of choosing the first one', async () => {
  await initial();
  published.set(url, new Map(assets));
  await expect(daily(root, join(root, 'backup'), friday)).rejects.toThrow('No se pudo confirmar la edición pública de Pages.');
  expect(events).toEqual([]);
  expect(commands).toEqual([]);
  expect(reconciliations).toBe(0);
});

it('does not overlap a publication in progress', async () => {
  await initial();
  const dir = join(root, 'backup');
  const marker = join(dir, '.publicando');
  mkdirSync(marker);
  writeFileSync(join(marker, 'owner'), 'other');
  await expect(daily(root, dir, friday)).rejects.toMatchObject({ code: 'EEXIST' });
  expect(readFileSync(join(marker, 'owner'), 'utf8')).toBe('other');
  expect(events).toEqual([]);
});
