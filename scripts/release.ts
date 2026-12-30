import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { hash } from 'node:crypto';
import { constants, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { identifyHistory, type Session } from '../src/lib/ecb.ts';
import { readUpdates } from '../src/lib/updates.ts';
import { packDaily, restoreEdition } from './difference.ts';
import { acquireMarkets } from './data.ts';
import { decodeMarkets, readMarketFiles, writeMarketFiles } from './marketFiles.ts';
import { hasEdition, jointEdition } from './edition.ts';
import { confirmClose, nextEdition } from './daily.ts';
import { archiveConfig, openArchive } from './archive.ts';

type Archive = Awaited<ReturnType<typeof openArchive>>;

const repo = 'aivm23/MundiFlux';
const site = 'https://mundiflux.com';
const tagPattern = /^v\d+\.\d+\.\d+(?:-beta\.\d+)?$/;
const stamp = '.svelte-kit/mundiflux-verified.json';
const required = ['index.html', 'es/fx/index.html', 'en/fx/index.html', '404.html', '_headers',
  'licencia.txt', 'avisos-terceros.txt', 'manrope-OFL.txt', 'mundiflux.svg', 'aivm23-logo.svg', 'aivm23-logo-fondo-claro.svg'];

// Do not pass the publishing step's credentials to the build or to another provider's CLI.
function childEnv(client?: 'gh' | 'wrangler') {
  const env = { ...process.env };
  for (const name of ['GITHUB_PERSONAL_ACCESS_TOKEN', 'MUNDIFLUX_STORAGE_EMAIL', 'MUNDIFLUX_STORAGE_PASSWORD', 'MUNDIFLUX_ARCHIVE_TARGET',
    'MUNDIFLUX_KV_TOKEN', 'SUPABASE_PUBLISHABLE_KEY']) delete env[name];
  if (client !== 'gh') {
    delete env.GH_TOKEN;
    delete env.GITHUB_TOKEN;
  }
  if (client !== 'wrangler') delete env.CLOUDFLARE_API_TOKEN;
  return env;
}

function git(root: string, ...args: string[]) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', env: childEnv() }).trim();
}

function stagedTree(root: string) {
  if (git(root, 'diff', '--name-only') || git(root, 'ls-files', '--others', '--exclude-standard')) {
    throw Error('Prepara los cambios que quieres probar con git add.');
  }
  return git(root, 'write-tree');
}

// Identify financial inputs by their role, not by a format shared with source and test fixtures.
const privateInputs = new Set([
  'src/lib/tff-futures.csv', 'src/lib/bop-ea21.json', 'src/lib/liq_daily_2026.csv',
  'src/lib/treasury-real-2026.csv', 'src/lib/euro-rates-2026.json', 'src/lib/bis-gli-usd.csv',
  'src/lib/prices.csv', 'src/lib/eurofxref-hist.zip', 'src/lib/markets.json', 'static/markets.json'
]);
const jointSources = ['scripts/marketFiles.ts', 'scripts/edition.ts', 'src/lib/treasury.ts',
  ...['capital', 'liquidity'].flatMap(section => ['+page.svelte', '+page.server.ts'].map(page =>
    `src/routes/[lang=locale]/${section}/${page}`))];
const jointFiles = ['es', 'en'].flatMap(lang => [`${lang}/capital/index.html`, `${lang}/liquidity/index.html`,
  `${lang}/capital/__data.json`, `${lang}/fx/__data.json`]);

function deliveryEntries(root: string, tree: string) {
  const entries = git(root, 'ls-tree', '-rz', tree).split('\0').filter(Boolean).map(entry => {
    const match = /^(100644|100755) blob ([a-f0-9]+)\t(.+)$/s.exec(entry);
    if (!match) throw Error('La entrega solo admite archivos normales de Git.');
    const [, mode, oid, name] = match;
    return { mode, oid, name };
  });
  const names = new Set(entries.map(entry => entry.name));
  const joint = jointSources.every(name => names.has(name));
  // Guard the inputs too: a permitted JS chunk can contain a bundled snapshot.
  for (const name of names) {
    if (privateInputs.has(name) || name.startsWith('tic-local/') || name.startsWith('src/lib/markets/') ||
        name.startsWith('static/markets/') || /^static\/updates(?:-.*)?\.zip$/.test(name) ||
        (!joint && (name === 'src/lib/treasury.ts' || /^src\/routes\/\[lang=locale\]\/(capital|liquidity)\//.test(name)))) {
      throw Error(`La edición local mixta no es publicable: ${name}.`);
    }
  }
  if (joint && !/^v\d+\.\d+\.\d+$/.test(version(root))) throw Error('La beta integrada no es publicable.');
  return { entries, joint };
}

function version(root: string) {
  const tag = 'v' + JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  if (!tagPattern.test(tag)) throw Error('Versión no válida.');
  return tag;
}

const packName = /^updates-[a-f0-9]{64}\.zip$/;

function localPack(root: string) {
  const dir = join(root, 'static');
  if (!existsSync(dir)) return;
  const names = readdirSync(dir).filter(name => /^updates(?:-.*)?\.zip$/.test(name));
  if (!names.length) return;
  const bytes = readFileSync(join(dir, names[0]));
  if (names.length > 1 || (names[0] !== 'updates.zip' && names[0] !== 'updates-' + hash('sha256', bytes) + '.zip')) {
    throw Error('Las novedades no coinciden con la entrega.');
  }
  return bytes;
}

function updates(files: Map<string, Uint8Array>) {
  const entries = [...files].filter(([name]) => packName.test(name));
  if (entries.length === 0) return;
  const [name, pack] = entries[0];
  if (entries.length !== 1 || name !== 'updates-' + hash('sha256', pack) + '.zip') {
    throw Error('Las novedades no coinciden con la entrega.');
  }
  return pack;
}

type Base = { id: string; first: Session; last: Session };
type DailyBuild = { base: Base; original: Uint8Array; pack?: Uint8Array; markets?: Buffer };

function identity(base: string, pack?: Uint8Array) {
  return pack ? hash('sha256', base + '\n' + hash('sha256', pack)) : base;
}

function snapshot(root: string, joint: boolean) {
  const tag = version(root);
  const dir = join(root, 'build');
  if (lstatSync(dir).isSymbolicLink()) throw Error('No publicar enlaces simbólicos.');
  const files = new Map<string, Buffer>();
  for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort()) {
    const path = join(dir, name);
    const info = lstatSync(path);
    if (info.isDirectory()) continue;
    const asset = /^_app\/immutable\/(assets|entry|nodes|chunks)\/[\w+.-]+\.(js|css|woff2|zip)$/.test(name);
    const data = packName.test(name) || ['_app/version.json', 'es/fx/__data.json', 'en/fx/__data.json'].includes(name);
    if (!info.isFile() || !(asset || data || required.includes(name) || (joint && jointFiles.includes(name)))) {
      throw Error(`Archivo no publicable: ${name}`);
    }
    files.set(name, readFileSync(path));
  }
  for (const name of joint ? [...required, ...jointFiles] : required) {
    if (!files.get(name)?.length) throw Error(`Falta ${name}.`);
  }
  const zip = [...files.keys()].filter(name => name.endsWith('.zip') && !packName.test(name));
  const original = readFileSync(join(root, 'src/lib/eurofxref-hist.zip'));
  if (zip.length !== 1 || !files.get(zip[0])!.equals(original)) throw Error('El ZIP no coincide con la edición local.');
  const input = localPack(root);
  const pack = updates(files);
  if (input ? !pack || !input.equals(pack) : pack) throw Error('Las novedades no coinciden con la entrega.');
  const fx = identity(hash('sha256', original), pack);
  const markets = joint ? readMarketFiles(root) : undefined;
  const edition = markets ? jointEdition(fx, markets) : fx;
  for (const lang of ['es', 'en']) {
    const html = files.get(`${lang}/fx/index.html`)!.toString();
    if (!html.includes(`MundiFlux ${tag} · MF11`) || !html.includes(`<small>SHA-256: ${fx}</small>`) ||
        (joint && (!hasEdition(html, edition) || !files.get(`${lang}/capital/index.html`)!.includes(`MundiFlux ${tag} · TIC`) ||
          !files.get(`${lang}/liquidity/index.html`)!.includes(`MundiFlux ${tag} · CMT`)))) {
      throw Error('La versión o la edición no coincide con el HTML.');
    }
  }
  const sums = inventory(files);
  return { tag, fx, edition, markets, files, sums, seal: hash('sha256', sums) };
}

export function prepare(root: string, data?: DailyBuild) {
  if (!data) rmSync(join(root, stamp), { force: true });
  const tree = stagedTree(root);
  // Read the immutable index snapshot, not the checkout or a later state of the index.
  const { entries, joint } = deliveryEntries(root, tree);
  const work = mkdtempSync(join(tmpdir(), 'mundiflux-verify-'));
  try {
    const env = childEnv();
    for (const { mode, oid, name } of entries) {
      const file = join(work, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, execFileSync('git', ['cat-file', 'blob', oid], { cwd: root, env }),
        { mode: mode === '100755' ? 0o755 : 0o644, flag: 'wx' });
    }
    cpSync(join(root, 'node_modules'), join(work, 'node_modules'), { recursive: true, verbatimSymlinks: true });
    const original = 'src/lib/eurofxref-hist.zip';
    const pack = data ? data.pack : localPack(root);
    const markets = data ? data.markets : joint ? readMarketFiles(root) : undefined;
    if (markets) writeMarketFiles(work, markets);
    if (data) {
      writeFileSync(join(work, original), data.original, { flag: 'wx' });
      if (pack) writeFileSync(join(work, '.mundiflux-base.json'), JSON.stringify(data.base), { flag: 'wx' });
    } else copyFileSync(join(root, original), join(work, original), constants.COPYFILE_EXCL);
    if (pack) {
      mkdirSync(join(work, 'static'), { recursive: true });
      writeFileSync(join(work, 'static/updates.zip'), pack, { flag: 'wx' });
    }
    const run = (...args: string[]) => execFileSync('pnpm', args, { cwd: work, stdio: 'inherit', env });
    run('test');
    run('check');
    if (data && pack) {
      execFileSync('pnpm', ['build'], { cwd: work, stdio: 'inherit',
        env: { ...env, MUNDIFLUX_ENDPOINTS_SHA256: hash('sha256', JSON.stringify(data.base)) } });
    } else run('build');
    const bundle = snapshot(work, joint);
    const { tag, seal, edition } = bundle;
    run('exec', 'playwright', 'test', '--project=chromium');
    if (tree !== stagedTree(root) || snapshot(work, joint).seal !== seal || (markets && !bundle.markets?.equals(markets))) {
      throw Error('La entrega cambió durante las pruebas.');
    }
    if (data) return { ...bundle, tree };
    mkdirSync(join(root, '.svelte-kit'), { recursive: true });
    rmSync(join(root, 'build'), { recursive: true, force: true });
    cpSync(join(work, 'build'), join(root, 'build'), { recursive: true });
    if (snapshot(root, joint).seal !== seal) throw Error('La copia de la entrega no coincide.');
    writeFileSync(join(root, stamp), JSON.stringify({ tree, tag, seal, edition }));
    console.log('Entrega verificada:', tag, seal);
    return { ...bundle, tree };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function backupPath(backup: string, tag: string, cutoff?: string, digest?: string) {
  // Rebuilding after a failed upload may change the build bytes for the same cutoff.
  const key = cutoff ? [tag, cutoff, digest].filter(Boolean).join('-') : tag;
  const dir = join(backup, key);
  const name = `MundiFlux-${key}.zip`;
  for (const path of [dir, join(dir, name), join(dir, name + '.sha256')]) {
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('El respaldo no admite enlaces simbólicos.');
  }
  return { dir, name };
}

function softwareArchive(backup: string, tag: string) {
  const { dir, name } = backupPath(backup, tag);
  return readFileSync(join(dir, name));
}

function backupSite(backup: string, { tag, files, sums, markets }: ReturnType<typeof snapshot>,
  source: Base | Buffer, cutoff?: string) {
  const archive = Buffer.isBuffer(source)
    ? packDaily(files, sums, source, markets)
    : zipSync({
        ...Object.fromEntries([...files].map(([path, bytes]) => ['build/' + path, bytes])),
        ...(markets && { 'markets.json': markets }),
        SHA256SUMS: Buffer.from(sums), 'MF11.json': Buffer.from(JSON.stringify(source))
      }, { mtime: new Date(2000, 0, 1) });
  const digest = hash('sha256', archive);
  const { dir, name } = backupPath(backup, tag, cutoff, digest);
  const check = `${digest}  ${name}\n`;
  if (!existsSync(dir)) {
    mkdirSync(dir, { mode: 0o700 });
    writeFileSync(join(dir, name), archive, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(dir, name + '.sha256'), check, { flag: 'wx', mode: 0o600 });
  }
  function verify() {
    const path = backupPath(backup, tag, cutoff, digest);
    const stored = readFileSync(join(path.dir, path.name));
    if (hash('sha256', stored) !== digest || readFileSync(join(path.dir, path.name + '.sha256'), 'utf8') !== check) {
      throw Error('La copia existente no coincide. No se sobrescribirá.');
    }
    // The authenticated delta binds the exact software ZIP that recovery will read from disk.
    verifyContents(stored, Buffer.isBuffer(source) ? softwareArchive(backup, tag) : undefined);
  }
  function verifyContents(stored: Buffer, base?: Buffer) {
    const { files: copy, markets: inputs } = restoreEdition(stored, base);
    if (markets ? !inputs?.equals(markets) : inputs) throw Error('No se pudo restaurar markets.json.');
    for (const [file, bytes] of files) {
      if (!copy.get(file) || !bytes.equals(copy.get(file)!)) throw Error(`No se pudo restaurar ${file}.`);
    }
  }
  verify();

  // Keep the ZIP reads and decompression before the final network check. Detect a
  // replacement during that check without reopening either archive afterwards.
  function revision() {
    const fixed = backupPath(backup, tag);
    const copy = backupPath(backup, tag, cutoff, digest);
    return [join(fixed.dir, fixed.name), join(copy.dir, copy.name), join(copy.dir, copy.name + '.sha256')]
      .map(file => {
        const { dev, ino, size, ctimeNs } = lstatSync(file, { bigint: true });
        return `${dev}:${ino}:${size}:${ctimeNs}`;
      }).join('/');
  }
  return { digest, verify, verifyContents, revision, archive };
}

class PendingPropagation extends Error {}

async function checkSite(files: Map<string, Buffer>, origin = site, afterUpload = false) {
  const headers = files.get('_headers')!.toString().trim().split('\n').slice(1);
  for (const [name, bytes] of files) {
    if (name === '_headers') continue;
    const missing = name === '404.html';
    const paths = missing ? ['pagina-inexistente', 'es/fx/recurso-ausente.js'] : [name.replace(/index\.html$/, '')];
    for (const path of paths) {
      const response = await fetch(`${origin}/${path}`, { redirect: 'manual' });
      if (response.status !== (missing ? 404 : 200)) {
        const message = `HTTP ${response.status}: /${path}`;
        if (afterUpload && response.status === 404 && name.startsWith('_app/immutable/')) {
          throw new PendingPropagation(message);
        }
        throw Error(message);
      }
      if (!bytes.equals(Buffer.from(await response.arrayBuffer()))) throw Error(`Contenido distinto: /${path}`);
      if (name.endsWith('.html')) {
        for (const rule of headers) {
          const [key, value] = rule.trim().split(': ');
          // Pages forces no-store on custom 404 responses, independently of _headers.
          const expected = missing && key === 'Cache-Control' ? 'no-store' : value;
          if (response.headers.get(key) !== expected) {
            if (afterUpload && key === 'Content-Security-Policy') {
              throw new PendingPropagation(`Cabecera distinta: ${key} en /${path}`);
            }
            throw Error(`Cabecera distinta: ${key}`);
          }
        }
      }
    }
  }
}

function checkedCommit(root: string, tag: string, sha: string, main = sha) {
  if (git(root, 'rev-parse', 'HEAD') !== sha || git(root, 'status', '--porcelain') ||
      git(root, 'rev-parse', `${tag}^{commit}`) !== sha) {
    throw Error('HEAD, la etiqueta y la entrega verificada deben coincidir.');
  }
  const remote = git(root, 'ls-remote', `https://github.com/${repo}.git`, 'refs/heads/main', `refs/tags/${tag}^{}`).split('\n');
  if (!remote.includes(`${main}\trefs/heads/main`) || !remote.includes(`${sha}\trefs/tags/${tag}^{}`)) {
    throw Error('Publica primero main y la etiqueta anotada en GitHub.');
  }
}

type Candidate = Pick<ReturnType<typeof snapshot>, 'tag' | 'edition' | 'files'>;

function inventory(files: Map<string, Buffer>) {
  return [...files].map(([name, bytes]) => `${hash('sha256', bytes)}  build/${name}\n`).join('');
}

type PagesRow = { Deployment: string; Id: string; Branch: string; Source: string };

// Older publishers could upload the same software more than once. Reconcile
// the release, not the Pages pointer: every matching origin must prove it.
async function equivalentSoftware(backup: string, matches: string[], history: PagesRow[]) {
  const pending = new Set(matches);
  let first: Published | undefined;
  for (const record of deployments()) {
    if (!Number.isSafeInteger(record?.id)) break;
    const status = deploymentStatus(record.id);
    if (!pending.has(status?.log_url)) continue;
    const data = record.payload;
    const source = history.find(row => row.Deployment === status.log_url);
    if (source?.Branch !== 'main' || typeof record.sha !== 'string' || source.Source !== record.sha.slice(0, 7) ||
        status.state !== 'success' || data?.cutoff !== undefined || typeof data?.version !== 'string' ||
        !tagPattern.test(data.version) || !/^[a-f0-9]{40}$/.test(record.sha) ||
        !/^[a-f0-9]{64}$/.test(data.archive_sha256)) break;
    first ??= { id: record.id, url: status.log_url, sha: record.sha, tag: data.version,
      digest: data.archive_sha256, edition: data.edition };
    if (record.sha !== first.sha || data.version !== first.tag || data.archive_sha256 !== first.digest ||
        data.edition !== first.edition) break;
    pending.delete(status.log_url);
    if (!pending.size) break;
  }
  if (!first || pending.size) throw Error('Verifica las entregas en GitHub.');
  const stored = softwareArchive(backup, first.tag);
  if (hash('sha256', stored) !== first.digest) throw Error('No coincide el respaldo de producción.');
  const entries = unzipSync(stored);
  const files = new Map(Object.keys(entries).filter(path => path.startsWith('build/')).sort()
    .map(path => [path.slice(6), Buffer.from(entries[path])]));
  if (entries['BASE.sha256'] || !entries.SHA256SUMS || required.some(name => !files.get(name)?.length) ||
      !files.get('es/fx/index.html')?.includes(`MundiFlux ${first.tag} · MF11`) ||
      !Buffer.from(inventory(files)).equals(entries.SHA256SUMS)) throw Error('Inventario de software no válido.');
  for (const origin of [...matches, site]) await checkSite(files, origin);
  // Use the latest equivalent GitHub success as the stable release reference.
  return first.url;
}

// Direct Upload may add a suffix when the project's original subdomain is taken.
const pagesHost = /^mundiflux(?:-[a-z0-9]+)?\.pages\.dev$/;
function isDeployment(url: unknown) {
  const host = process.env.MUNDIFLUX_PAGES_HOST ?? 'mundiflux.pages.dev';
  return pagesHost.test(host) && typeof url === 'string' &&
    /^https:\/\/[a-z0-9-]+\.([a-z0-9-]+\.pages\.dev)$/.exec(url)?.[1] === host;
}

async function liveProduction(backup: string, cwd = tmpdir(), candidate?: Candidate,
    cold?: { deployment: Published; remote: Archive }) {
  const list = (): PagesRow[] => JSON.parse(execFileSync('wrangler',
    ['pages', 'deployment', 'list', '--project-name', 'mundiflux', '--environment', 'production', '--json'],
    { cwd, encoding: 'utf8', env: { ...childEnv('wrangler'), CI: '1', WRANGLER_SEND_METRICS: 'false' } }));
  const history = list();
  // A rollback need not reorder the production deployments.
  async function page(origin: string) {
    const response = await fetch(origin + '/es/fx/', {
      redirect: 'error', cache: 'no-cache', signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw Error(origin === site ? 'No se pudo confirmar la edición pública de Pages.' : `HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
  const live = await page(site);
  const matches = new Set<string>();
  let existing: { url: string; id: string } | undefined;
  const unavailable = new Set<string>();
  for (const { Deployment, Id } of history) {
    if (!isDeployment(Deployment)) throw Error('Proyecto de Pages no confirmado.');
    let html: Buffer;
    try {
      html = await page(Deployment);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Error de red';
      console.warn(`No se pudo consultar ${Deployment}/es/fx/: ${reason}.`);
      unavailable.add(Deployment);
      continue;
    }
    if (candidate && html.equals(candidate.files.get('es/fx/index.html')!)) {
      if (existing && existing.url !== Deployment) throw Error('No se pudo confirmar la edición pública de Pages.');
      existing = { url: Deployment, id: Id };
    }
    if (live.equals(html)) matches.add(Deployment);
  }
  if (!matches.size) throw Error('La producción de Pages ha cambiado.');
  // A distinct rollback must be diagnosed without the newest ZIP. A matching
  // release needs that ZIP before we can prove equivalent Pages origins.
  if (cold && matches.has(cold.deployment.url)) await retrieve(backup, cold.deployment, cold.remote);
  const origins = [...matches].sort();
  let match = origins[0];
  if (origins.length > 1) {
    try {
      match = await equivalentSoftware(backup, origins, history);
      const urls = (rows: typeof history) => rows.map(row => row.Deployment).sort().join('\n');
      if (urls(list()) !== urls(history)) throw Error('La producción de Pages ha cambiado.');
    } catch (cause) {
      throw Error('No se pudo confirmar la edición pública de Pages. Comprueba estas URL: ' + origins.join(', '), { cause });
    }
  }
  if (unavailable.size) confirmDistinctDeployments(live, match, unavailable, candidate);
  // Re-sample after the scan: a rollback can happen while historical URLs are pending.
  if (!live.equals(await page(site))) throw Error('La producción de Pages ha cambiado.');
  return { url: match, existing, origins };
}

async function assertProduction(backup: string, previous: string, cwd: string, candidate: Candidate) {
  const { url, existing } = await liveProduction(backup, cwd, candidate);
  if (url !== previous) throw Error('La producción de Pages ha cambiado.');
  if (existing) throw Error('La entrega ya existe en Pages.');
}

function production(path: string) {
  return JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com',
    `repos/${repo}/deployments${path}`], { encoding: 'utf8', env: childEnv('gh') }));
}

const deployments = () => production('?environment=production&per_page=100');

function deploymentStatus(id: number) {
  const statuses = production(`/${id}/statuses?per_page=100`);
  return statuses.find((s: { state: string }) => s.state !== 'inactive');
}

// Only a confirmed, distinct release can rule out an unreadable URL, in either rollback order.
function confirmDistinctDeployments(live: Buffer, match: string, unavailable: Set<string>,
  candidate?: Candidate) {
  const pending = new Set([match, ...unavailable]);
  const confirmed = new Map<string, { version: string; edition?: string }>();
  for (const record of deployments()) {
    if (!Number.isSafeInteger(record?.id)) break;
    const status = deploymentStatus(record.id);
    if (status?.state !== 'success' || !pending.has(status.log_url)) continue;
    const data = record.payload;
    if (typeof data?.version !== 'string' || !tagPattern.test(data.version) ||
        (data.edition !== undefined && (typeof data.edition !== 'string' || !/^[a-f0-9]{64}$/.test(data.edition)))) break;
    confirmed.set(status.log_url, data);
    pending.delete(status.log_url);
    if (!pending.size) break;
  }
  const current = confirmed.get(match);
  // A joint page still shows the FX digest for comparisons, not the identity of the entire edition.
  if (!current || !live.includes(`MundiFlux ${current.version} · MF11`) ||
      (current.edition && !(live.includes('mundiflux-edition') ? hasEdition(live.toString(), current.edition) :
        live.includes(`<small>SHA-256: ${current.edition}</small>`)))) {
    throw Error('No se pudo confirmar la edición pública de Pages.');
  }
  for (const url of unavailable) {
    const other = confirmed.get(url);
    if (!other || (candidate && candidate.tag === other.version &&
        (!other.edition || other.edition === candidate.edition)) || (current.version === other.version &&
        (!current.edition || !other.edition || current.edition === other.edition))) {
      throw Error('No se pudo confirmar la edición pública de Pages.');
    }
  }
}

type Published = {
  id: number; url: string; sha: string; tag: string; digest: string; cutoff?: string; edition?: string;
};

type ActionsRun = { remote: Archive; sha: string; main: string; previousId: number };

async function latest(backup: string, { remote, expectedId }: { remote?: Archive; expectedId?: number } = {}) {
  // GitHub can mark earlier successes inactive. A Pages rollback restores their URL.
  let live: string | undefined;
  let newer: Published | undefined;
  for (const record of deployments()) {
    if (!Number.isSafeInteger(record?.id)) break;
    const status = deploymentStatus(record.id);
    if (!status || status.state === 'failure' || status.state === 'error') continue;
    if (status.state !== 'success') break;
    const data = record.payload;
    if (!isDeployment(status.log_url) ||
        typeof data?.version !== 'string' || !tagPattern.test(data.version) || !/^[a-f0-9]{64}$/.test(data.archive_sha256) ||
        (data.cutoff !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(data.cutoff))) break;
    const confirmed: Published = { id: record.id, url: status.log_url, sha: record.sha, tag: data.version,
      cutoff: data.cutoff, digest: data.archive_sha256, edition: data.edition };
    live ??= (await liveProduction(backup, tmpdir(), undefined,
      remote && { deployment: confirmed, remote })).url;
    if (confirmed.url === live) {
      if (expectedId !== undefined && (confirmed.id !== expectedId || newer)) {
        throw Error('La producción de Pages ha cambiado.');
      }
      return { ...confirmed, newer };
    }
    newer ??= confirmed;
  }
  if (newer) throw Error('La producción de Pages ha cambiado.');
  throw Error('Verifica la producción anterior en GitHub.');
}

async function endpoints(bytes: Uint8Array): Promise<Base> {
  const { id, sessions } = await identifyHistory(bytes);
  return { id, first: sessions[0], last: sessions.at(-1)! };
}

async function restored(backup: string, previous: Published) {
  const { tag, cutoff, digest } = previous;
  let path = backupPath(backup, tag, cutoff, digest);
  if (cutoff && !lstatSync(path.dir, { throwIfNoEntry: false })) path = backupPath(backup, tag, cutoff);
  const stored = readFileSync(join(path.dir, path.name));
  if (hash('sha256', stored) !== digest) throw Error('No coincide el respaldo de producción.');

  // Only open a base archive once its exact bytes have been authenticated by the active release.
  const marker = unzipSync(stored, { filter: f => f.name === 'BASE.sha256' })['BASE.sha256'];
  let software = stored;
  if (marker) {
    software = softwareArchive(backup, tag);
    if (!Buffer.from(marker).equals(Buffer.from(hash('sha256', software) + '\n'))) {
      throw Error('No coincide la base del respaldo diario.');
    }
  }
  const metadata = unzipSync(software, { filter: f => ['MF11.json', 'SHA256SUMS', 'markets.json'].includes(f.name) });
  const meta = metadata['MF11.json'];
  // Early Divisas archives only have the original ZIP and no inventory.
  const legacy = !marker && !Object.keys(metadata).length && tag.startsWith('v0.');
  const { files, markets } = legacy ? {
    files: new Map(Object.entries(unzipSync(stored, { filter: f => f.name.endsWith('.zip') }))
      .map(([name, bytes]) => [name.slice(6), Buffer.from(bytes)])), markets: undefined
  } : restoreEdition(stored, marker ? software : undefined);
  if (markets) decodeMarkets(markets);
  const pack = updates(files);
  const zips = [...files].filter(([name]) => name.endsWith('.zip') && !packName.test(name));
  if (zips.length !== 1) throw Error('La entrega anterior debe contener un único ZIP del BCE.');
  const original = zips[0][1];
  // Older software backups contain no private endpoint summary.
  const base: Base = meta ? JSON.parse(Buffer.from(meta).toString()) : await endpoints(original);
  const fx = identity(base.id, pack);
  const id = markets ? jointEdition(fx, markets) : fx;
  if (hash('sha256', original) !== base.id || ((markets || previous.edition !== undefined) && previous.edition !== id)) {
    throw Error('La edición archivada no coincide con GitHub.');
  }
  const last = pack ? (await readUpdates(pack, base.last)).at(-1)! : base.last;
  if (cutoff && cutoff !== last.date) throw Error('La edición archivada no coincide con GitHub.');
  // A legacy dated ZIP can seed a new software release, never a delta tied to the tag's ZIP.
  return { id, fx, markets, base, last, original, pack, dailyFiles: marker ? files : undefined,
    software: cutoff && !marker ? undefined : software };
}

function backupDirectory() {
  const dir = process.env.MUNDIFLUX_BACKUP_DIR ?? join(homedir(), 'Nextcloud/Proyectos/MundiFlux/Produccion');
  if (!isAbsolute(dir)) throw Error('MUNDIFLUX_BACKUP_DIR debe ser una ruta absoluta.');
  return dir;
}

async function exclusive(backup: string, run: () => Promise<void>) {
  if (realpathSync(backup) !== resolve(backup)) throw Error('El respaldo no admite enlaces simbólicos.');
  const marker = join(backup, '.publicando');
  mkdirSync(marker, { mode: 0o700 });
  try {
    await run();
  } finally {
    rmdirSync(marker);
  }
}

// Never undo an operator's rollback from the unattended timer. Wrangler's Pages
// CLI cannot reactivate a deployment; identify and verify it for the dashboard.
async function reactivation(backup: string, active: Published, current: Awaited<ReturnType<typeof restored>>,
    target: Published): Promise<never> {
  if (target.sha !== active.sha || target.tag !== active.tag || !target.cutoff || target.cutoff < current.last.date || !target.edition) {
    throw Error('Verifica la producción anterior en GitHub.');
  }
  const { dailyFiles, id, fx, markets } = await restored(backup, target);
  if (!dailyFiles || (target.cutoff === current.last.date && (!markets || !current.markets || fx !== current.fx || id === current.id))) {
    throw Error('Verifica la producción anterior en GitHub.');
  }
  await checkSite(dailyFiles, target.url);
  const { url, existing, origins } = await liveProduction(backup, tmpdir(), { tag: target.tag, edition: id, files: dailyFiles });
  if (url !== active.url || existing?.url !== target.url ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(existing.id)) {
    throw Error('La producción de Pages ha cambiado.');
  }
  const label = markets ? 'la edición con cierre BCE' : 'BCE';
  throw Error(`Pages sirve ${origins.join(' o ')}. Para reactivar ${label} ${target.cutoff} (${target.url}, ${existing.id}), ` +
    'comprueba que la activa no cambió y usa Workers & Pages → mundiflux → Deployments → All deployments → ⋯ → Rollback to this deployment. Después ejecuta pnpm run daily.');
}

// Populate the existing publisher's private disk layout from a trusted GitHub digest.
// A dated archive authenticates its own base, not the previous daily edition.
async function retrieve(backup: string, previous: Published, remote: Archive) {
  const { tag, cutoff, digest } = previous;
  async function download(sha: string, date?: string) {
    const bytes = await remote.read(sha);
    const { dir, name } = backupPath(backup, tag, date, sha);
    mkdirSync(dir, { mode: 0o700 });
    writeFileSync(join(dir, name), bytes, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(dir, name + '.sha256'), `${sha}  ${name}\n`, { flag: 'wx', mode: 0o600 });
    return bytes;
  }
  const stored = await download(digest, cutoff);
  if (!cutoff) return;
  const marker = unzipSync(stored, { filter: f => f.name === 'BASE.sha256' })['BASE.sha256'];
  // A complete dated ZIP has no separate base. restored() validates its
  // edition and only permits it as input to a new software release.
  if (!marker) return;
  if (!/^[a-f0-9]{64}\n$/.test(Buffer.from(marker).toString())) {
    throw Error('No coincide la base del respaldo diario.');
  }
  await download(Buffer.from(marker).toString().slice(0, 64));
}

export async function publishFromActions(root: string, operation: string, now = new Date()) {
  const env = process.env;
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_REPOSITORY !== repo || env.GITHUB_REF !== 'refs/heads/main' ||
      (operation !== 'daily' && operation !== 'release') ||
      (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' && !(operation === 'daily' && env.GITHUB_EVENT_NAME === 'schedule')) ||
      !env.GH_TOKEN || !env.CLOUDFLARE_API_TOKEN || !/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID ?? '') ||
      !pagesHost.test(env.MUNDIFLUX_PAGES_HOST ?? '')) {
    throw Error('La ejecución de producción de GitHub Actions no está autorizada.');
  }
  // Fail before git ls-remote; openArchive revalidates at the authentication boundary.
  archiveConfig(env);
  const sha = git(root, 'rev-parse', 'HEAD');
  const main = env.GITHUB_SHA;
  const software = operation === 'daily' ? env.MUNDIFLUX_SOFTWARE_SHA ?? main : main;
  if (!main || sha !== software || (sha !== main && env.GITHUB_WORKFLOW_SHA !== main)) {
    throw Error('La ejecución de producción de GitHub Actions no está autorizada.');
  }
  const { joint } = deliveryEntries(root, git(root, 'rev-parse', sha + '^{tree}'));
  const tag = version(root);
  checkedCommit(root, tag, sha, main);
  const remote = await openArchive(env);
  const backup = mkdtempSync(join(tmpdir(), 'mundiflux-archive-'));
  try {
    const previous = await latest(backup, { remote });
    if (previous.newer) throw Error('Pages sirve una versión anterior. Concilia la reversión antes de publicar.');
    const actions = { remote, sha, main, previousId: previous.id };
    if (operation === 'daily') {
      await daily(root, backup, now, actions);
      return;
    }
    // Only software releases need input files in the clean Actions checkout.
    if (previous.tag === tag) throw Error('La versión de software ya está publicada. Usa daily.');
    const active = await restored(backup, previous);
    if (joint) writeMarketFiles(root, active.markets ?? await acquireMarkets(now));
    writeFileSync(join(root, 'src/lib/eurofxref-hist.zip'), active.original, { flag: 'wx' });
    if (active.pack) writeFileSync(join(root, 'static/updates.zip'), active.pack, { flag: 'wx' });
    prepare(root);
    await release(root, backup, actions);
  } finally {
    rmSync(backup, { recursive: true, force: true });
  }
}

export async function daily(root: string, backup = backupDirectory(), now = new Date(), actions?: ActionsRun) {
  await exclusive(backup, async () => {
    const tag = version(root);
    const sha = actions?.sha ?? git(root, 'rev-parse', 'HEAD');
    const tree = git(root, 'rev-parse', sha + '^{tree}');
    const { joint } = deliveryEntries(root, tree);
    checkedCommit(root, tag, sha, actions?.main);
    const previous = await latest(backup, { expectedId: actions?.previousId });
    if (previous.sha !== sha || previous.tag !== tag) throw Error('Verifica la producción anterior en GitHub.');
    const active = await restored(backup, previous);
    if (joint !== !!active.markets) throw Error('La edición archivada no coincide con GitHub.');
    if (previous.newer) return reactivation(backup, previous, active, previous.newer);
    const candidate = await nextEdition(active.last, now, active.pack);
    const markets = active.markets && await acquireMarkets(now, active.markets);
    if (!candidate && (!active.markets || active.markets.equals(markets!))) {
      console.log(joint ? `Sin cambios desde la edición con cierre BCE ${active.last.date}.` :
        `Sin sesiones pendientes desde ${active.last.date}.`);
      return;
    }
    if (!active.software) throw Error('Publica primero una versión de software con la edición diaria completa.');
    if (candidate?.sessions.length === 1) await confirmClose(active.last, candidate.sessions[0]);
    const cutoff = candidate?.sessions.at(-1)?.date ?? active.last.date;
    const pack = candidate?.bytes ?? active.pack;
    const fx = identity(active.base.id, pack);
    const bundle = prepare(root, { base: active.base, original: active.original, pack, markets });
    if (bundle.tree !== tree || bundle.tag !== tag || bundle.edition !== (markets ? jointEdition(fx, markets) : fx)) {
      throw Error('La versión o el despliegue cambió durante las pruebas.');
    }
    checkedCommit(root, tag, sha, actions?.main);
    const current = await latest(backup);
    if (current.id !== previous.id || current.newer) {
      throw Error('La versión o el despliegue cambió durante las pruebas.');
    }
    await publish(root, backup, bundle, sha, previous.url, active.software, actions, cutoff);
  });
}

export async function release(root: string, backup = backupDirectory(), actions?: ActionsRun) {
  const sha = actions?.sha ?? git(root, 'rev-parse', 'HEAD');
  const tree = git(root, 'rev-parse', sha + '^{tree}');
  const { joint } = deliveryEntries(root, tree);
  const bundle = snapshot(root, joint);
  const proof = JSON.parse(readFileSync(join(root, stamp), 'utf8'));
  if (proof.tree !== tree || proof.seal !== bundle.seal || proof.tag !== bundle.tag || proof.edition !== bundle.edition) {
    throw Error('HEAD, la etiqueta y la entrega verificada deben coincidir.');
  }
  checkedCommit(root, bundle.tag, sha);
  await exclusive(backup, async () => {
    const previous = await latest(backup, { expectedId: actions?.previousId });
    const active = await restored(backup, previous);
    if (active.fx !== bundle.fx || (active.markets && active.id !== bundle.edition)) {
      throw Error('Usa el ZIP de la última edición publicada.');
    }
    if (previous.tag === bundle.tag && previous.sha === sha && !previous.cutoff) {
      if (backupSite(backup, bundle, active.base).digest !== previous.digest) {
        throw Error('No coincide el respaldo de producción.');
      }
      await checkSite(bundle.files);
      console.log(`La versión ${bundle.tag} ya está publicada.`);
      return;
    }
    await publish(root, backup, bundle, sha, previous.url, active.base, actions);
  });
}

async function publish(root: string, backup: string, bundle: ReturnType<typeof snapshot>, sha: string,
  previous: string, source: Base | Buffer, actions?: ActionsRun, cutoff?: string) {
  const { tag, files } = bundle;
  const label = cutoff ? `${tag} · BCE ${cutoff}` : tag;
  const temp = mkdtempSync(join(tmpdir(), 'mundiflux-release-'));
  function post(path: string, data: object) {
    return JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com', '--method', 'POST',
      `repos/${repo}/deployments${path}`, '--input', '-'], { cwd: temp, input: JSON.stringify(data), encoding: 'utf8', env: childEnv('gh') }));
  }
  try {
    // Upload only the checked bytes, never the live working tree or its Functions directory.
    for (const [name, bytes] of files) {
      const file = join(temp, 'build', name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
    await assertProduction(backup, previous, temp, bundle);
    const { digest: archive, verify, verifyContents, revision, archive: bytes } = backupSite(backup, bundle, source, cutoff);
    if (actions) {
      await actions.remote.save(Buffer.from(bytes), {
        base: Buffer.isBuffer(source) ? source : undefined,
        verify(provider, stored, base) {
          verifyContents(stored, base);
          console.log(`${provider}: restauración verificada (${base ? 'base y diferencia' : 'software'}).`);
        }
      });
      checkedCommit(root, tag, sha, actions.main);
    }
    const { id, sha: recorded } = post('', { ref: sha, environment: 'production', auto_merge: false,
      production_environment: true, description: `MundiFlux ${label}`,
      payload: { version: tag, archive_sha256: archive, cutoff, edition: bundle.edition } });
    if (!Number.isSafeInteger(id) || recorded !== sha) throw Error('GitHub no confirmó el despliegue.');
    console.log(`GitHub Deployments: ${id}`);
    const statuses = `/${id}/statuses`;
    let url: string;
    try {
      if (post(statuses, { state: 'in_progress' }).state !== 'in_progress') throw Error('GitHub no confirmó el inicio.');
      const before = cutoff ? revision() : undefined;
      if (cutoff) verify();
      await assertProduction(backup, previous, temp, bundle);
      if (cutoff && revision() !== before) throw Error('No coincide la base del respaldo diario.');
      const output = join(temp, 'wrangler.ndjson');
      execFileSync('wrangler', ['pages', 'deploy', 'build', '--project-name', 'mundiflux', '--branch', 'main',
        '--commit-hash', sha, '--commit-message', `MundiFlux ${label}`], {
        cwd: temp, stdio: 'inherit', env: { ...childEnv('wrangler'), CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_OUTPUT_FILE_PATH: output }
      });
      const event = readFileSync(output, 'utf8').trim().split('\n').map(line => JSON.parse(line))
        .find(item => item.type === 'pages-deploy' && item.pages_project === 'mundiflux');
      if (!isDeployment(event?.url)) throw Error('Entrega de Pages no confirmada.');
      url = event.url;
      console.log(url);
      // Pages may acknowledge an upload before the new CSP and immutable assets propagate.
      for (let attempt = 1; ; attempt++) {
        try {
          await checkSite(files, site, true);
          break;
        } catch (error) {
          if (!(error instanceof PendingPropagation) || attempt >= 4) throw error;
          console.warn(`${error.message}. Nueva comprobación HTTPS en 5 s.`);
          await delay(5000);
        }
      }
    } catch (error) {
      try {
        post(statuses, { state: 'failure', description: 'Falló la carga o la verificación pública.' });
      } catch (report) {
        throw new AggregateError([error, report], 'También falló el aviso a GitHub.');
      }
      throw error;
    }
    const final = post(statuses, { state: 'success', environment_url: site, log_url: url, description: `${label} · HTTPS verificado` });
    if (final.state !== 'success') throw Error('GitHub no confirmó el estado final.');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const usage = 'Usa pnpm run verify, pnpm run release o pnpm run daily sin argumentos adicionales.';
  if (process.argv[2] === 'production') {
    if (process.argv.length !== 4) throw Error('Solo en GitHub Actions: node scripts/release.ts production release|daily.');
    await publishFromActions(process.cwd(), process.argv[3]);
  } else if (process.argv.length !== 3) throw Error(usage);
  else if (process.argv[2] === 'verify') prepare(process.cwd());
  else if (process.argv[2] === 'release') await release(process.cwd());
  else if (process.argv[2] === 'daily') await daily(process.cwd());
  else throw Error(usage);
}
