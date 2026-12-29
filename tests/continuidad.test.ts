import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { zipSync } from 'fflate';
import { restoreContinuity } from '../scripts/continuidad.ts';

const mocks = vi.hoisted(() => ({ cli: vi.fn(), digests: new Map<string, string>() }));
vi.mock('node:child_process', () => ({ execFileSync: mocks.cli }));
vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn() }));
vi.mock('node:module', () => ({ createRequire: () => (name: string) => {
  expect(name).toBe(join(runner, 'pages/node_modules/blake3-wasm'));
  return { hash: (value: string) => Buffer.from(hash('sha256', value), 'hex') };
} }));
vi.mock('node:crypto', async importOriginal => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return { ...actual, hash: (algorithm: string, data: string | Uint8Array) => {
    const digest = actual.hash(algorithm, data);
    return mocks.digests.get(digest) ?? digest;
  } };
});

const repo = 'aivm23/MundiFlux';
const base = '11b03e04f2e5a1c9c700fc228105520bdc2cde80';
const original = '334568354b9be4e0dbcb1789bea0dc129273816a';
const checkout = 'c'.repeat(40);
const id = 8713562135;
const digest = '696bcdf76fa5583206b352d30e31d38c4374b3a3b9eb92fb4795e36d9a1cafe3';
const edition = 'ea9e28fca64c075275c728bf99e8a29fbd68956cd17c6905cea606d45b107bf4';
const site = 'https://mundiflux.com';
const old = 'https://eac14c50.mundiflux.pages.dev';
const host = 'mundiflux-prueba.pages.dev';
const immutable = 'https://a1b2c3d4.' + host;
const account = 'a'.repeat(32);
const namespace = 'b'.repeat(32);
const ref = 'c'.repeat(20);
const api = `https://api.github.com/repos/${repo}`;
const main = `${api}/git/ref/heads/main`;
const records = `${api}/deployments?environment=production&per_page=1`;
const statuses = `${api}/deployments/${id}/statuses?per_page=1`;
const cf = `https://api.cloudflare.com/client/v4/accounts/${account}`;
const project = `${cf}/pages/projects/mundiflux`;
const deployments = `${project}/deployments?page=1&per_page=10`;
const sb = `https://${ref}.supabase.co`;
const kv = `${cf}/storage/kv/namespaces/${namespace}`;
const object = `ensayo-00000000-0000-0000-0000-000000000000-${digest}.zip`;
const copies = [`${sb}/storage/v1/object/authenticated/mundiflux-ensayo/${object}`, `${kv}/values/${object}`];
const workflow = '.github/workflows/continuidad.yml';
const newPaths = [workflow, 'scripts/continuidad.ts', 'tests/continuidad.test.ts'];
const removed = ['.github/workflows/produccion.yml', '.github/workflows/vigilancia.yml'];
const releasePath = 'scripts/release.ts';
const exportLine = 'export { checkSite, identity, inventory, packName, required, updates };\n';
const releaseCode = 'function inventory() {}\n\ntype PagesRow = {};\n';
const blob = (path: string) => `100644 blob ${checkout}\t${path}\0`;
const delta = [...newPaths.map(path => `A\0${path}\0`), ...removed.map(path => `D\0${path}\0`), `M\0${releasePath}\0`].join('');
const contextError = 'La continuidad solo se ejecuta desde el despacho autorizado.';
const treeError = 'La copia de trabajo no corresponde al parche público de continuidad.';
const githubError = 'GitHub no confirma main y la entrega original de producción.';
const archiveError = 'No se pudieron verificar las dos copias del respaldo.';
const zipError = 'El respaldo no contiene el inventario público exacto de continuidad.';
const oldError = 'No coincide la edición original servida por HTTPS.';
const pagesError = 'Pages no confirma el proyecto de destino vacío.';
const uploadError = 'Carga o verificación sin confirmar. Concilia en Pages; no repitas la carga.';

let root: string;
let temp: string;
let runner: string;
let files: Map<string, Buffer>;
let archive: Uint8Array<ArrayBuffer>;
const assets = 'https://api.cloudflare.com/client/v4/pages/assets';
const deploy = project + '/deployments';
const published = { id: 'a1b2c3d4-5c4d-4e3f-abcd-123456789012', url: immutable, project_name: 'mundiflux',
  environment: 'production', deployment_trigger: { metadata: { branch: 'main', commit_hash: original } },
  latest_stage: { name: 'deploy', status: 'success' } };
const confirmation = deploy + '/' + published.id;
let network: ReturnType<typeof vi.fn<typeof mockedFetch>>;
let intercept: (url: string, call: number) => Response | undefined;
let git: (args: string[]) => string | undefined;
const result = (data: unknown, result_info?: unknown) => Response.json({ success: true, result: data, result_info });
const emptyPage = { count: 0, page: 1, per_page: 10, total_count: 0 };
const production = { id, sha: original, environment: 'production', production_environment: true,
  payload: { version: 'v1.0.0', archive_sha256: digest, edition } };
const success = { state: 'success', log_url: old, environment_url: site };
const target = { name: 'mundiflux', production_branch: 'main', subdomain: host, source: null, domains: [host] };
const zipOptions = { mtime: new Date(2000, 0, 1) };

function zip(change?: (entries: Record<string, Buffer>) => void) {
  const ordered = [...files.keys()].sort();
  const entries = Object.fromEntries(ordered.map(name => [`build/${name}`, files.get(name)!]));
  entries.SHA256SUMS = sums(entries);
  entries['MF11.json'] = Buffer.from('{"private":"fixture"}');
  change?.(entries);
  authenticate(zipSync(entries, zipOptions));
}

function sums(entries: Record<string, Buffer>) {
  return Buffer.from(Object.keys(entries).filter(name => name.startsWith('build/')).sort()
    .map(name => `${hash('sha256', entries[name])}  ${name}\n`).join(''));
}

// Only the final archive and combined edition digests stand in for the pinned values.
function authenticate(bytes: Uint8Array<ArrayBuffer>) {
  archive = bytes;
  mocks.digests.set(hash('sha256', bytes), digest);
}

async function mockedFetch(url: string, options?: RequestInit): Promise<Response> {
  const headers = new Headers(options?.headers);
  if (url === `${sb}/auth/v1/token?grant_type=password`) {
    expect(options).toMatchObject({ method: 'POST', redirect: 'error' });
    expect(headers.get('authorization')).toBeNull();
    return Response.json({ access_token: 'session-fixture' });
  }
  const asset = url.startsWith(assets + '/');
  expect(options?.method ?? 'GET').toBe(asset || url === deploy ? 'POST' : 'GET');
  expect(options?.redirect).toMatch(/^(error|manual)$/);
  const authorization = asset ? 'upload-fixture' : url.startsWith(api + '/') ? 'gh-fixture' : url.startsWith(project) ? 'pages-fixture'
    : url.startsWith(kv) ? 'kv-fixture' : url.startsWith(sb) ? 'session-fixture' : null;
  expect(headers.get('authorization')).toBe(authorization && `Bearer ${authorization}`);
  const override = intercept(url, network.mock.calls.filter(([called]) => called === url).length);
  if (override) return override;
  if (url === project + '/upload-token') return result({ jwt: 'upload-fixture' });
  if (url === assets + '/check-missing') return result(JSON.parse(String(options?.body)).hashes);
  if (url === assets + '/upload' || url === assets + '/upsert-hashes') return result(null);
  if (url === deploy || url === confirmation) return result(published);
  if (url === main) return Response.json({ ref: 'refs/heads/main', object: { type: 'commit', sha: checkout } });
  if (url === records) return Response.json([production]);
  if (url === statuses) return Response.json([success]);
  if (url === project) return result(target);
  if (url === `${project}/domains`) return result([]);
  if (url === deployments) return result([], emptyPage);
  if (copies.includes(url)) return new Response(archive);
  if (url === `${sb}/storage/v1/bucket/mundiflux-ensayo`) return Response.json({ id: 'mundiflux-ensayo', public: false });
  if (url === kv) return result({ title: 'mundiflux-ensayo' });
  const { origin, pathname } = new URL(url);
  if (![site, old, immutable].includes(origin)) throw Error(`HTTPS no simulado: ${url}`);
  const missing = pathname === '/pagina-inexistente' || pathname === '/es/fx/recurso-ausente.js';
  const name = missing ? '404.html' : pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '');
  const bytes = files.get(name);
  if (!bytes) throw Error(`Ruta no simulada: ${name}`);
  return new Response(new Uint8Array(bytes), { status: missing ? 404 : 200, headers: {
    'Content-Security-Policy': "default-src 'self'", 'Cache-Control': missing ? 'no-store' : 'public'
  } });
}

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'mundiflux-continuidad-prueba-'));
  root = join(temp, 'repo');
  runner = join(temp, 'runner');
  mkdirSync(root);
  mkdirSync(runner);
  const env = { GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REPOSITORY: repo,
    GITHUB_REF: 'refs/heads/main', GITHUB_SHA: checkout, GITHUB_RUN_ATTEMPT: '1', GITHUB_WORKFLOW_SHA: checkout,
    GITHUB_WORKFLOW_REF: `${repo}/${workflow}@refs/heads/main`, GH_TOKEN: 'gh-fixture', RUNNER_TEMP: runner,
    CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: 'pages-fixture', MUNDIFLUX_PAGES_HOST: host,
    MUNDIFLUX_KV_ACCOUNT_ID: account, CLOUDFLARE_KV_NAMESPACE_ID: namespace, MUNDIFLUX_KV_TOKEN: 'kv-fixture',
    SUPABASE_PROJECT_REF: ref, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
    MUNDIFLUX_STORAGE_EMAIL: 'fixture@example.invalid', MUNDIFLUX_STORAGE_PASSWORD: 'fixture-only',
    MUNDIFLUX_ARCHIVE_TARGET: `${ref}:${account}:${namespace}`, NODE_OPTIONS: 'fixture-not-for-child',
    GITHUB_TOKEN: 'ambient-fixture', CLOUDFLARE_API_KEY: 'ambient-fixture' };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const names = ['index.html', 'es/fx/index.html', 'en/fx/index.html', '404.html', '_headers', 'licencia.txt',
    'avisos-terceros.txt', 'manrope-OFL.txt', 'mundiflux.svg', 'aivm23-logo.svg', 'aivm23-logo-fondo-claro.svg',
    '_app/version.json', 'es/fx/__data.json', 'en/fx/__data.json',
    ...Array.from({ length: 34 }, (_, i) => `_app/immutable/chunks/modulo.${i}.js`)];
  files = new Map(names.map(name => [name, Buffer.from(`${name} MundiFlux v1.0.0 · MF11 <small>SHA-256: ${edition}</small>`)]));
  files.set('_headers', Buffer.from("/*\n  Content-Security-Policy: default-src 'self'\n  Cache-Control: public\n"));
  const ecb = Buffer.from(zipSync({ 'base.csv': Buffer.from('base sintética') }, zipOptions));
  const pack = Buffer.from(zipSync({ 'novedades.csv': Buffer.from('novedades sintéticas') }, zipOptions));
  const packDigest = hash('sha256', pack);
  files.set('_app/immutable/assets/eurofxref-hist.prueba.zip', ecb);
  files.set(`updates-${packDigest}.zip`, pack);
  mocks.digests.set(hash('sha256', `${hash('sha256', ecb)}\n${packDigest}`), edition);
  zip();
  network = vi.fn(mockedFetch);
  vi.stubGlobal('fetch', network);
  intercept = () => undefined;
  git = () => undefined;
  mocks.cli.mockImplementation((command: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }) => {
    if (command === '/usr/bin/git') {
      expect(options.cwd).toBe(root);
      expect(options.env).toEqual({ PATH: '/usr/bin:/bin', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0' });
      const override = git(args);
      if (override !== undefined) return override;
      if (args[0] === 'rev-list') return `${checkout} ${base}\n`;
      if (args[0] === 'status') return '';
      if (args[0] === 'diff') return delta;
      if (args[0] === 'ls-tree') return [...newPaths, releasePath].map(blob).join('');
      if (args[0] === 'show') return args[1] === `HEAD:${releasePath}`
        ? releaseCode.replace('type PagesRow', exportLine + '\ntype PagesRow') : releaseCode;
      throw Error('Git no simulado.');
    }
    throw Error('No debe ejecutar otro cliente con las credenciales de producción.');
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mocks.cli.mockReset();
  mocks.digests.clear();
  rmSync(temp, { recursive: true, force: true });
});

async function refuse(message: string, uploads = 0) {
  await expect(restoreContinuity(root)).rejects.toThrow(new RegExp(`^${message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  expect(network.mock.calls.filter(([url]) => url === deploy)).toHaveLength(uploads);
  expect(readdirSync(runner)).toEqual([]);
}

it('restaura una vez los 50 archivos públicos, tras comprobar ambos orígenes y volver a leer GitHub', async () => {
  await expect(restoreContinuity(root)).resolves.toBeUndefined();
  expect(readdirSync(runner)).toEqual([]);
  const urls = network.mock.calls.map(([url]) => url);
  expect(urls.filter(url => url.startsWith(assets) || url === deploy || url === confirmation))
    .toEqual([assets + '/check-missing', assets + '/upload', assets + '/upsert-hashes', deploy, confirmation]);
  const body = (url: string) => network.mock.calls.find(([key]) => key === url)![1]!.body;
  const assetsSent = JSON.parse(String(body(assets + '/upload')));
  const form = body(deploy) as FormData;
  expect([...form.keys()].sort()).toEqual(['_headers', 'branch', 'commit_hash', 'commit_message', 'manifest']);
  expect(form.get('branch')).toBe('main');
  expect(form.get('commit_hash')).toBe(original);
  expect(form.get('commit_message')).toBe('MundiFlux v1.0.0 · Continuidad');
  expect(Buffer.from(await (form.get('_headers') as File).arrayBuffer())).toEqual(files.get('_headers'));
  const manifest = JSON.parse(String(form.get('manifest')));
  expect(Object.keys(manifest)).toHaveLength(49);
  expect(assetsSent).toHaveLength(49);
  for (const [name, data] of files) {
    if (name === '_headers') continue;
    const value = data.toString('base64');
    const key = hash('sha256', value + extname(name).slice(1)).slice(0, 32);
    expect(manifest['/' + name]).toBe(key);
    expect(assetsSent).toContainEqual({ key, value, base64: true, metadata: { contentType: expect.any(String) } });
  }
  expect(mocks.cli.mock.calls.every(([command]) => command === '/usr/bin/git')).toBe(true);
  expect(urls.indexOf(deployments)).toBeLessThan(urls.indexOf(assets + '/upload'));
  expect(urls.lastIndexOf(deployments)).toBeGreaterThan(urls.indexOf(assets + '/upload'));
  expect(urls.indexOf(deploy)).toBeGreaterThan(urls.lastIndexOf(deployments));
  expect(urls.filter(url => [main, records, statuses].includes(url))).toEqual([
    main, records, statuses, main, records, statuses, main, records, statuses
  ]);
  expect(urls.filter(url => copies.includes(url))).toEqual(copies);
  expect(urls.indexOf(deployments)).toBeGreaterThan(urls.indexOf(statuses, urls.indexOf(statuses) + 1));
  expect(urls.lastIndexOf(statuses)).toBeGreaterThan(urls.indexOf(assets + '/upload'));
  expect(urls.lastIndexOf(statuses)).toBeLessThan(urls.lastIndexOf(deployments));
  for (const origin of [site, old, immutable]) {
    expect(urls.filter(url => url.startsWith(origin + '/'))).toHaveLength(50);
    expect(urls).toContain(`${origin}/pagina-inexistente`);
    expect(urls).toContain(`${origin}/es/fx/recurso-ausente.js`);
  }
});

it.each([
  ['GITHUB_ACTIONS', 'false'], ['GITHUB_EVENT_NAME', 'schedule'], ['GITHUB_REPOSITORY', 'otro/mundiflux'],
  ['GITHUB_REF', 'refs/heads/pruebas'], ['GITHUB_RUN_ATTEMPT', '2'], ['GITHUB_WORKFLOW_SHA', 'b'.repeat(40)],
  ['GITHUB_WORKFLOW_REF', `${repo}/.github/workflows/produccion.yml@refs/heads/main`],
  ['GH_TOKEN', undefined], ['MUNDIFLUX_STORAGE_PASSWORD', undefined], ['MUNDIFLUX_ARCHIVE_TARGET', 'otro'],
  ['MUNDIFLUX_PAGES_HOST', 'mundiflux.pages.dev'], ['MUNDIFLUX_PAGES_HOST', 'mundiflux-prueba.pages.dev.ejemplo.invalid'],
  ['CLOUDFLARE_API_TOKEN', 'kv-fixture']
])('rechaza configuración o contexto %s = %s sin consultar proveedores', async (key, value) => {
  vi.stubEnv(key, value);
  await refuse(contextError);
  expect(network).not.toHaveBeenCalled();
  expect(mocks.cli).not.toHaveBeenCalled();
});

it.each([
  ['HEAD no coincide', 'rev-list', `${base} ${base}\n`], ['padre incorrecto', 'rev-list', `${checkout} ${original}\n`],
  ['más de un padre', 'rev-list', `${checkout} ${base} ${original}\n`], ['árbol sucio', 'status', ' M scripts/continuidad.ts'],
  ['código mixto', 'diff', delta + 'A\0src/dato.csv\0'], ['producción activa', 'diff', delta.replace(`D\0${removed[0]}\0`, '')],
  ['vigilancia activa', 'diff', delta.replace(`D\0${removed[1]}\0`, '')],
  ['otro flujo activo', 'diff', delta + 'A\0.github/workflows/otro.yaml\0'],
  ['enlace simbólico', 'ls-tree', [...newPaths, releasePath].map(blob).join('').replace('100644', '120000')]
])('rechaza %s antes de consultar proveedores', async (_case, command, response) => {
  git = args => args[0] === command ? response : undefined;
  await refuse(treeError);
  expect(network).not.toHaveBeenCalled();
});

it('no admite otro cambio en el publicador aunque coincidan los nombres del parche', async () => {
  git = args => args[1] === `HEAD:${releasePath}` ? releaseCode + '\n' : undefined;
  await refuse(treeError);
  expect(network).not.toHaveBeenCalled();
});

it.each([
  ['main obsoleto', main, 1, { ref: 'refs/heads/main', object: { type: 'commit', sha: base } }],
  ['main cambió durante la comprobación', main, 2, { ref: 'refs/heads/main', object: { type: 'commit', sha: base } }],
  ['otro despliegue', records, 1, [{ ...production, id: 42 }]],
  ['otro SHA', records, 1, [{ ...production, sha: base }]],
  ['otra versión', records, 1, [{ ...production, payload: { ...production.payload, version: 'v0.0.0' } }]],
  ['corte diario', records, 1, [{ ...production, payload: { ...production.payload, cutoff: '2000-01-01' } }]],
  ['otro respaldo', records, 1, [{ ...production, payload: { ...production.payload, archive_sha256: edition } }]],
  ['otra edición', records, 1, [{ ...production, payload: { ...production.payload, edition: digest } }]],
  ['otra URL inmutable', statuses, 1, [{ ...success, log_url: immutable }]],
  ['otro dominio público', statuses, 1, [{ ...success, environment_url: old }]],
  ['cambió el estado', statuses, 2, [{ ...success, state: 'inactive' }]]
])('rechaza %s sin consultar Pages', async (_case, endpoint, count, data) => {
  intercept = (url, call) => url === endpoint && call === count ? Response.json(data) : undefined;
  await refuse(githubError);
  expect(network.mock.calls.some(([url]) => url.startsWith(project))).toBe(false);
});

it.each(copies.flatMap(url => [[url, 404], [url, 200]] as const))('rechaza una copia ausente o corrupta en %s (HTTP %s)', async (endpoint, status) => {
  intercept = url => url === endpoint ? new Response('copia no válida', { status }) : undefined;
  await refuse(archiveError);
});

it('rechaza copias distintas aun si coinciden las huellas simuladas', async () => {
  const other = archive.slice();
  other[10] ^= 1;
  mocks.digests.set(hash('sha256', other), digest);
  intercept = url => url === copies[1] ? new Response(other) : undefined;
  await refuse(archiveError);
});

it.each([
  'build/../fuera.js', 'build/_app/immutable/chunks/../../entrada.js', 'build/functions/index.js', 'build/MF11.json',
  'build/_worker.js', 'build/_routes.json', '/build/fuera.js', 'build/privado.zip', 'BASE.sha256'
])('rechaza una entrada no canónica (%s)', async name => {
  zip(entries => {
    const replaced = 'build/_app/immutable/chunks/modulo.0.js';
    entries[name] = entries[replaced];
    delete entries[replaced];
    entries.SHA256SUMS = sums(entries);
  });
  await refuse(zipError);
  expect(network.mock.calls.map(([url]) => url)).not.toContain(`${site}/`);
});

it.each(['SHA256SUMS alterado', 'falta MF11.json', 'falta un archivo público', 'cabeceras ZIP discrepantes'])('rechaza un ZIP con %s', async problem => {
  if (problem === 'cabeceras ZIP discrepantes') {
    const other = archive.slice();
    other[30] = 0x2e;
    authenticate(other);
  } else {
    zip(entries => {
      if (problem === 'SHA256SUMS alterado') entries.SHA256SUMS[0] ^= 1;
      else if (problem === 'falta MF11.json') delete entries['MF11.json'];
      else delete entries['build/index.html'];
    });
  }
  await refuse(zipError);
});

it.each(['nombre', 'edición combinada'])('rechaza el ZIP de novedades cuando no coincide %s', async problem => {
  const name = [...files.keys()].find(file => file.startsWith('updates-'))!;
  const changed = Buffer.from(zipSync({ 'novedades.csv': Buffer.from('otras novedades') }, zipOptions));
  files.delete(name);
  files.set(problem === 'nombre' ? name : `updates-${hash('sha256', changed)}.zip`, changed);
  zip();
  await refuse(zipError);
  expect(network.mock.calls.map(([url]) => url)).not.toContain(`${site}/`);
});

it.each(['es', 'en'].flatMap(lang => [[lang, 'versión'], [lang, 'huella']]))('rechaza en %s el HTML con %s distinta', async (lang, field) => {
  const name = `${lang}/fx/index.html`;
  const html = files.get(name)!.toString();
  files.set(name, Buffer.from(field === 'versión' ? html.replace('v1.0.0', 'v1.0.1') : html.replace('SHA-256:', 'otra huella:')));
  zip();
  await refuse(zipError);
  expect(network.mock.calls.map(([url]) => url)).not.toContain(`${site}/`);
});

it.each([site, old])('exige que %s sirva la edición original antes de consultar Pages', async origin => {
  intercept = url => url === `${origin}/es/fx/` ? new Response('redirección', { status: 302, headers: { location: immutable } }) : undefined;
  await refuse(oldError);
  expect(network.mock.calls.some(([url]) => url.startsWith(project))).toBe(false);
});

it.each([
  ['proyecto ausente', project, () => new Response('detalle interno', { status: 404 })],
  ['host distinto', project, () => result({ ...target, subdomain: 'mundiflux.pages.dev' })],
  ['rama distinta', project, () => result({ ...target, production_branch: 'preview' })],
  ['integración Git', project, () => result({ ...target, source: { type: 'github' } })],
  ['dominio personalizado', `${project}/domains`, () => result([{ name: 'ejemplo.invalid' }])],
  ['despliegue previo', deployments, () => result([{ id: 'otro' }], { ...emptyPage, count: 1, total_count: 1 })],
  ['página vacía de inventario ocupado', deployments, () => result([], { ...emptyPage, total_count: 1 })],
  ['otra página', deployments, () => result([], { ...emptyPage, page: 2 })],
  ['paginación ausente', deployments, () => result([])]
] as const)('no carga sobre un destino con %s', async (_case, endpoint, response) => {
  intercept = url => url === endpoint ? response() : undefined;
  await refuse(pagesError);
});

it('omite los recursos ya presentes y solo consulta el estado del despliegue aceptado', async () => {
  const file = files.get('index.html')!;
  const key = hash('sha256', file.toString('base64') + 'html').slice(0, 32);
  intercept = (url, call) => {
    if (url === assets + '/check-missing') return result([key]);
    if (url === confirmation && call === 1) return result({ ...published, latest_stage: { name: 'deploy', status: 'active' } });
  };
  await restoreContinuity(root);
  const sent = network.mock.calls.find(([url]) => url === assets + '/upload')!;
  expect(JSON.parse(String(sent[1]!.body))).toEqual([
    { key, value: file.toString('base64'), base64: true, metadata: { contentType: 'text/html' } }
  ]);
  expect(network.mock.calls.filter(([url]) => url === deploy)).toHaveLength(1);
  expect(network.mock.calls.filter(([url]) => url === confirmation)).toHaveLength(2);
});

it.each(['upload', 'upsert-hashes'])('se detiene si %s devuelve éxito y errores a la vez', async phase => {
  const failed = `${assets}/${phase}`;
  intercept = url => url === failed ? Response.json({
    success: true, errors: [{ code: 10000, message: 'detalle interno' }], result: null
  }) : undefined;
  await refuse('No se pudieron confirmar los recursos de Pages.');
  expect(network.mock.calls.at(-1)?.[0]).toBe(failed);
  expect(network.mock.calls.filter(([url]) => url === failed)).toHaveLength(1);
});

it('no publica si main cambia mientras se cargan los recursos', async () => {
  intercept = (url, call) => url === main && call === 3
    ? Response.json({ ref: 'refs/heads/main', object: { type: 'commit', sha: base } }) : undefined;
  await refuse(githubError);
  expect(network.mock.calls.filter(([url]) => url === assets + '/upload')).toHaveLength(1);
});

it('no publica si el destino deja de estar vacío durante la carga de recursos', async () => {
  intercept = (url, call) => url === deployments && call === 2 ? result([published]) : undefined;
  await refuse(pagesError);
});

it.each(['sin respuesta', '8000000', 'dos resultados', 'host indebido', 'alias no inmutable'])('no repite la carga ante un resultado %s', async problem => {
  intercept = url => {
    if (url !== deploy) return;
    if (problem === 'sin respuesta') throw Error('diagnóstico interno con fixture-only');
    if (problem === '8000000') return Response.json({ success: false, errors: [{ code: 8000000 }] });
    if (problem === 'dos resultados') return result([published, published]);
    return result({ ...published, url: problem === 'host indebido' ? old : `https://main.${host}` });
  };
  await refuse(uploadError, 1);
});

it.each([
  ['otro commit', { deployment_trigger: { metadata: { branch: 'main', commit_hash: checkout } } }],
  ['otro entorno', { environment: 'preview' }],
  ['fallo de publicación', { latest_stage: { name: 'deploy', status: 'failure' } }]
])('no confirma ni repite la carga con %s', async (_case, changes) => {
  intercept = url => url === confirmation ? result({ ...published, ...changes }) : undefined;
  await refuse(uploadError, 1);
  expect(network.mock.calls.some(([url]) => url.startsWith(immutable))).toBe(false);
});

it.each(['cabecera', '404'])('no repite la carga aunque falle la comprobación final de %s', async check => {
  intercept = url => url === `${immutable}/${check === '404' ? 'pagina-inexistente' : ''}`
    ? new Response(new Uint8Array(files.get(check === '404' ? '404.html' : 'index.html')!)) : undefined;
  await refuse(uploadError, 1);
});
