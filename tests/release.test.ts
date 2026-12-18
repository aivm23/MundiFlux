import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { syntheticZip } from './pilot-fixture.ts';
import { source } from '../src/lib/ecb.ts';
import { daily, prepare, release } from '../scripts/release.ts';

const cli = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ execFileSync: cli }));

const sha = 'a'.repeat(40);
const tag = 'v0.1.0-beta.3';
const url = 'https://1234abcd.mundiflux.pages.dev';
const dates = ['2026-12-16', '2026-12-17'];
const original = syntheticZip(dates);
const newer = syntheticZip([...dates, '2026-12-18']);
let payload: Record<string, string>;
let state: string;
let production: string;
let interrupted: string;
let changeAfterStart: boolean;
let loseStartResponse: boolean;
let deployId: number;
let confirmed: string;
const past: { id: number; payload: typeof payload; url: string; state: string }[] = [];
const id = hash('sha256', original);
let root: string;
let onRun: ((cmd: string, cwd: string) => void) | undefined;
let remote: string;
let releasedTag: string;
const commands: string[] = [];
let omitPolicy: boolean;
let failed: string;
const events: string[] = [];
const assets = new Map<string, string | Uint8Array<ArrayBuffer>>();

function build(dir: string, bytes: Uint8Array) {
  for (const file of ['index.html', 'es/fx/index.html', 'en/fx/index.html', '404.html', '_headers',
    '_app/immutable/assets/data.zip', 'licencia.txt', 'avisos-terceros.txt', 'manrope-OFL.txt',
    'mundiflux.svg', 'aivm23-logo.svg', 'aivm23-logo-fondo-claro.svg']) {
    const content = file.endsWith('.zip') ? new Uint8Array(bytes) : file === '_headers' ? '/*\n  Content-Security-Policy: test\n'
      : file + ' MundiFlux ' + tag + ' · MF11 ' + hash('sha256', bytes);
    const path = join(dir, 'build', file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mundiflux-test-'));
  onRun = undefined;
  production = url;
  interrupted = '';
  changeAfterStart = false;
  loseStartResponse = false;
  deployId = 42;
  confirmed = url;
  past.length = 0;
  state = 'success';
  remote = sha;
  releasedTag = sha;
  commands.length = 0;
  failed = '';
  omitPolicy = false;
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
      if (args[0] === 'ls-tree') return '100644 blob aa\tpackage.json\0' + '100644 blob bb\tsrc/lib/main.ts\0';
      if (args[0] === 'cat-file') return args[2] === 'aa' ? JSON.stringify({ version: tag.slice(1), scripts: { test: 'vitest' } }) : 'staged';
      if (args[0] === 'ls-remote') return remote + '\trefs/heads/main\n' + releasedTag + '\trefs/tags/' + tag + '^{}\n';
      return ['rev-parse', 'write-tree'].includes(args[0]) ? sha : '';
    }
    if (cmd === 'pnpm') {
      commands.push(args.join(' '));
      if (opts.cwd !== root && args[0] === 'build') {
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
          if (current.id < deployId && current.state === 'success') results.unshift({ state: 'inactive', log_url: '' });
          return JSON.stringify(results);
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
          confirmed = data.log_url;
        }
      }
      return JSON.stringify({ id: deployId, sha, state: data.state });
    }
    expect(cmd).toBe('wrangler');
    if (args[1] === 'deployment') return JSON.stringify([{ Deployment: production }]);
    expect(args).toContain(sha);
    expect(readFileSync(join(opts.cwd, 'build/es/fx/index.html'), 'utf8')).toContain(payload.edition ?? id);
    events.push('upload');
    production = 'https://upload-' + deployId + '.mundiflux.pages.dev';
    assets.clear();
    const dir = join(opts.cwd, 'build');
    for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
      if (statSync(join(dir, file)).isFile()) assets.set('/' + file.replace(/index\.html$/, ''), new Uint8Array(readFileSync(join(dir, file))));
    }
    writeFileSync(opts.env.WRANGLER_OUTPUT_FILE_PATH, JSON.stringify({
      type: 'pages-deploy', pages_project: 'mundiflux', url: production
    }));
    return '';
  });
  vi.stubGlobal('fetch', async (input: string) => {
    if (input === source) {
      events.push('BCE');
      return new Response(new Uint8Array(newer));
    }
    const path = new URL(input).pathname;
    const seen = assets.get(path);
    events.push(path);
    return new Response(seen ?? assets.get('/404.html'), {
      status: failed === path ? 522 : seen ? 200 : 404, headers: !seen && omitPolicy ? {} : { 'Content-Security-Policy': 'test' }
    });
  });
});

afterEach(() => {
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
  expect(Object.keys(unzipSync(zip))).toHaveLength(assets.size + 1);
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

it('requires the same security headers on the real 404 response', async () => {
  prepare(root);
  omitPolicy = true;
  await expect(release(root, join(root, 'backup'))).rejects.toThrow(/Content-Security-Policy/);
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
  expect(payload).toEqual({ version: tag, archive_sha256: hash('sha256', zip),
    cutoff: '2026-12-18', edition: hash('sha256', newer) });
  expect(unzipSync(zip)['build/_app/immutable/assets/data.zip']).toEqual(newer);
  expect(readFileSync(path)).toEqual(saved);
  expect(readFileSync(join(root, 'src/lib/eurofxref-hist.zip'))).toEqual(Buffer.from(original));
  expect(readFileSync(join(root, '.svelte-kit/mundiflux-verified.json'))).toEqual(before);
  expect(readFileSync(join(root, 'build/es/fx/index.html'), 'utf8')).toContain(id);
  events.length = commands.length = 0;
  await daily(root, backup, friday);
  expect(events).toEqual([]);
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

it('prevents a software release from restoring stale data after a daily update', async () => {
  await initial();
  const backup = join(root, 'backup');
  await daily(root, backup, friday);
  events.length = 0;
  await expect(release(root, backup)).rejects.toThrow('Usa el ZIP de la última edición publicada.');
  expect(events).toEqual([]);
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

it('uses the matching verified release after Pages rolls back to an older URL', async () => {
  await initial();
  const before = production;
  await daily(root, join(root, 'backup'), friday);
  expect(production).not.toBe(before);
  expect(past[0].id).not.toBe(deployId);
  production = before;
  events.length = 0;
  await release(root, join(root, 'backup'));
  expect(events.slice(0, 3)).toEqual(['create', 'in_progress', 'upload']);
  expect(events.at(-1)).toBe('success');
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
