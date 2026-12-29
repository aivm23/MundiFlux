import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, isAbsolute, join, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { unzipSync, zipSync } from 'fflate';
import { archiveConfig, openArchive } from './archive.ts';
import { checkSite, identity, inventory, packName, required, updates } from './release.ts';

const repo = 'aivm23/MundiFlux';
const branch = 'refs/heads/main';
const workflow = '.github/workflows/continuidad.yml';
const base = '11b03e04f2e5a1c9c700fc228105520bdc2cde80';
const original = {
  id: 8713562135, sha: '334568354b9be4e0dbcb1789bea0dc129273816a', version: 'v1.0.0',
  digest: '696bcdf76fa5583206b352d30e31d38c4374b3a3b9eb92fb4795e36d9a1cafe3',
  edition: 'ea9e28fca64c075275c728bf99e8a29fbd68956cd17c6905cea606d45b107bf4',
  origin: 'https://eac14c50.mundiflux.pages.dev', site: 'https://mundiflux.com'
};
const contextError = 'La continuidad solo se ejecuta desde el despacho autorizado.';
const githubError = 'GitHub no confirma main y la entrega original de producción.';
const path = '/usr/bin:/bin';
const bearer = /^[A-Za-z0-9._~+/-]+=*$/;

class ContinuityError extends Error {}

function checkout(root: string, sha: string) {
  const git = (...args: string[]) => execFileSync('/usr/bin/git', args, {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: path, GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0' }
  });
  if (git('rev-list', '--parents', '-n', '1', 'HEAD').trim() !== `${sha} ${base}` ||
      git('status', '--porcelain', '--untracked-files=all')) throw Error();

  // Allow only the three temporary files, the pure export and the removal of both schedules.
  const release = 'scripts/release.ts';
  const added = [workflow, 'scripts/continuidad.ts', 'tests/continuidad.test.ts'];
  const expected = [...added.map(name => `A\0${name}`), `M\0${release}`,
    'D\0.github/workflows/produccion.yml', 'D\0.github/workflows/vigilancia.yml'];
  const parts = git('diff', '--no-ext-diff', '--no-renames', '--name-status', '-z', base, sha).split('\0');
  if (parts.pop() !== '' || parts.length !== expected.length * 2) throw Error();
  const changes = parts.filter((_, i) => i % 2 === 0).map((status, i) => `${status}\0${parts[i * 2 + 1]}`);
  if (changes.sort().join('\n') !== expected.sort().join('\n')) throw Error();
  const names = git('ls-tree', '-r', '-z', '--full-tree', sha, '--', '.github/workflows/', ...added.slice(1), release)
    .split('\0').filter(Boolean).map(line => /^100644 blob [a-f0-9]{40}\t([^\n]+)$/.exec(line)?.[1]);
  if (names.sort().join('\n') !== [...added, release].sort().join('\n')) throw Error();
  const publicRelease = git('show', `${base}:${release}`);
  const exported = publicRelease.replace('\ntype PagesRow =',
    '\nexport { checkSite, identity, inventory, packName, required, updates };\n\ntype PagesRow =');
  if (exported === publicRelease || git('show', `HEAD:${release}`) !== exported) throw Error();
}

async function request(url: string, token: string, body?: string | FormData) {
  const headers = new Headers({ authorization: `Bearer ${token}`, accept: 'application/json' });
  if (typeof body === 'string') headers.set('content-type', 'application/json');
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST', headers, body,
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30_000)
  });
  if (response.status !== 200) throw Error();
  const reply = await response.json();
  if (reply?.errors !== undefined && (!Array.isArray(reply.errors) || reply.errors.length > 0)) throw Error();
  return reply;
}

async function verifyGitHub(sha: string, token: string) {
  const api = `https://api.github.com/repos/${repo}`;
  const main = await request(`${api}/git/ref/heads/main`, token);
  if (main?.ref !== branch || main.object?.type !== 'commit' || main.object.sha !== sha) throw Error();
  const records = await request(`${api}/deployments?environment=production&per_page=1`, token);
  const record = Array.isArray(records) && records.length === 1 ? records[0] : undefined;
  const payload = record?.payload;
  if (record?.id !== original.id || record.sha !== original.sha || record.environment !== 'production' ||
      record.production_environment !== true || payload?.version !== original.version ||
      payload.archive_sha256 !== original.digest || payload.edition !== original.edition || payload.cutoff !== undefined) throw Error();
  const statuses = await request(`${api}/deployments/${original.id}/statuses?per_page=1`, token);
  const status = Array.isArray(statuses) && statuses.length === 1 ? statuses[0] : undefined;
  if (status?.state !== 'success' || status.log_url !== original.origin || status.environment_url !== original.site) throw Error();
}

async function verifyEmptyPages(url: string, host: string, token: string) {
  const body = await request(url, token);
  const p = body?.result;
  if (body?.success !== true || p?.name !== 'mundiflux' || p.production_branch !== 'main' || p.subdomain !== host ||
      p.source != null || p.latest_deployment != null || p.canonical_deployment != null ||
      (p.domains !== undefined && (!Array.isArray(p.domains) || p.domains.length > 1 || p.domains.some((d: unknown) => d !== host)))) throw Error();

  const domains = await request(`${url}/domains`, token);
  const list = await request(`${url}/deployments?page=1&per_page=10`, token);
  const empty = (body: { success?: unknown; result?: unknown }) =>
    body?.success === true && Array.isArray(body.result) && body.result.length === 0;
  const emptyPage = (page: { page?: unknown; count?: unknown; total_count?: unknown; total_pages?: unknown }) =>
    page?.page === 1 && page.count === 0 && page.total_count === 0 &&
    (page.total_pages === undefined || page.total_pages === 0 || page.total_pages === 1);
  if (!empty(domains) || (domains.result_info !== undefined && !emptyPage(domains.result_info)) ||
      !empty(list) || !emptyPage(list.result_info) || list.result_info.per_page !== 10) throw Error();
}

const publicName = (name: string) => required.includes(name) || packName.test(name) ||
  ['_app/version.json', 'es/fx/__data.json', 'en/fx/__data.json'].includes(name) ||
  /^_app\/immutable\/(assets|entry|nodes|chunks)\/[\w+.-]+\.(js|css|woff2|zip)$/.test(name);

function publicFiles(zip: Buffer) {
  const publicCount = 50;
  let count = 0;
  const { SHA256SUMS: sums, 'MF11.json': meta, ...build } = unzipSync(zip, {
    filter: ({ originalSize }) => {
      if (++count > publicCount + 2 || originalSize > 25 * 1024 * 1024) throw Error();
      return true;
    }
  });
  const files = new Map<string, Buffer>();
  for (const name of Object.keys(build).sort()) {
    if (!name.startsWith('build/') || !publicName(name.slice(6))) throw Error();
    files.set(name.slice(6), Buffer.from(build[name]));
  }
  if (files.size !== publicCount || !meta?.length || !sums || !Buffer.from(inventory(files)).equals(sums) ||
      required.some(name => !files.get(name)?.length)) throw Error();
  // Require the exact software ZIP representation, not just the entries returned by unzipSync.
  const canonical = zipSync({
    ...Object.fromEntries([...files].map(([name, bytes]) => [`build/${name}`, bytes])), SHA256SUMS: sums, 'MF11.json': meta
  }, { mtime: new Date(2000, 0, 1) });
  if (!zip.equals(canonical)) throw Error();

  const histories = [...files.keys()].filter(name => name.endsWith('.zip') && !packName.test(name));
  const pack = updates(files);
  if (histories.length !== 1 || !pack || identity(hash('sha256', files.get(histories[0])!), pack) !== original.edition) throw Error();
  for (const lang of ['es', 'en']) {
    const html = files.get(`${lang}/fx/index.html`)!;
    if (!html.includes(`MundiFlux ${original.version} · MF11`) || !html.includes(`<small>SHA-256: ${original.edition}</small>`)) throw Error();
  }
  return files;
}

// Direct Upload: unlike Wrangler's creation loop on error 8000000, submit the manifest only once.
const types: Record<string, string> = {
  html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json',
  svg: 'image/svg+xml', woff2: 'font/woff2', txt: 'text/plain', zip: 'application/zip'
};

async function uploadAssets(project: string, token: string, runner: string, files: Map<string, Buffer>) {
  const { hash: blake3 } = createRequire(import.meta.url)(join(runner, 'pages/node_modules/blake3-wasm')) as {
    hash(input: string): Buffer;
  };
  const manifest: Record<string, string> = {};
  const assets = new Map<string, { key: string; value: string; base64: true; metadata: { contentType: string } }>();
  for (const [name, bytes] of files) {
    if (name === '_headers') continue;
    const extension = extname(name).slice(1);
    const contentType = types[extension];
    if (!contentType) throw Error();
    const value = bytes.toString('base64');
    const key = blake3(value + extension).toString('hex').slice(0, 32);
    manifest['/' + name] = key;
    assets.set(key, { key, value, base64: true, metadata: { contentType } });
  }

  const auth = await request(project + '/upload-token', token);
  const jwt = auth?.result?.jwt;
  if (auth?.success !== true || typeof jwt !== 'string' || !bearer.test(jwt) || jwt === token) throw Error();
  const hashes = [...assets.keys()];
  async function send(path: string, payload: unknown) {
    const reply = await request('https://api.cloudflare.com/client/v4/pages/assets/' + path, jwt, JSON.stringify(payload));
    if (reply?.success !== true) throw Error();
    return reply.result;
  }
  const missing = await send('check-missing', { hashes });
  if (!Array.isArray(missing) || new Set(missing).size !== missing.length || missing.some(k => !assets.has(k))) throw Error();
  if (missing.length) await send('upload', missing.map(key => assets.get(key)));
  await send('upsert-hashes', { hashes });

  const form = new FormData();
  form.set('manifest', JSON.stringify(manifest));
  form.set('_headers', new File([new Uint8Array(files.get('_headers')!)], '_headers'));
  form.set('branch', 'main');
  form.set('commit_hash', original.sha);
  form.set('commit_message', 'MundiFlux v1.0.0 · Continuidad');
  return form;
}

async function deployOnce(project: string, host: string, token: string, form: FormData) {
  const endpoint = project + '/deployments';
  const created = await request(endpoint, token, form);
  const id = created?.result?.id;
  if (created?.success !== true || typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9-]+$/.test(id)) throw Error();
  const url = `https://${id.slice(0, 8)}.${host}`;
  if (created.result.url !== url) throw Error();
  // Only read the accepted ID while Pages moves through its asynchronous stages.
  for (const ms of [1000, 2000, 4000, 8000, 16000]) {
    await delay(ms);
    const reply = await request(endpoint + '/' + id, token);
    const d = reply?.result;
    const meta = d?.deployment_trigger?.metadata;
    if (reply?.success !== true || d?.id !== id || d.url !== url || d.project_name !== 'mundiflux' ||
        d.environment !== 'production' || meta?.branch !== 'main' || meta.commit_hash !== original.sha) throw Error();
    if (d.latest_stage?.name === 'deploy' && d.latest_stage.status === 'success') return url;
    if (!['idle', 'active', 'success'].includes(d.latest_stage?.status)) throw Error();
  }
  throw Error();
}

export async function restoreContinuity(root: string): Promise<void> {
  const env = process.env;
  let failure = contextError;
  try {
    const { GITHUB_SHA: sha, GH_TOKEN: github, CLOUDFLARE_API_TOKEN: pages, CLOUDFLARE_ACCOUNT_ID: account,
      MUNDIFLUX_PAGES_HOST: host, RUNNER_TEMP: runner } = env;
    if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_REPOSITORY !== repo ||
        env.GITHUB_REF !== branch || env.GITHUB_RUN_ATTEMPT !== '1' || env.GITHUB_WORKFLOW_REF !== `${repo}/${workflow}@${branch}` ||
        !sha || !/^[a-f0-9]{40}$/.test(sha) || env.GITHUB_WORKFLOW_SHA !== sha || !runner || !isAbsolute(runner) ||
        !github || !bearer.test(github) || !pages || !bearer.test(pages) || !account || !/^[a-f0-9]{32}$/.test(account) ||
        !host || !/^mundiflux-[a-z0-9]+\.pages\.dev$/.test(host)) throw Error();
    archiveConfig(env);
    const tempRoot = realpathSync(runner);
    const worktree = realpathSync(root);
    if (tempRoot === worktree || tempRoot.startsWith(worktree + sep)) throw Error();

    failure = 'La copia de trabajo no corresponde al parche público de continuidad.';
    checkout(worktree, sha);
    failure = githubError;
    await verifyGitHub(sha, github);
    failure = 'No se pudieron verificar las dos copias del respaldo.';
    const bytes = await (await openArchive(env)).read(original.digest);
    failure = 'El respaldo no contiene el inventario público exacto de continuidad.';
    const files = publicFiles(bytes);
    failure = 'No coincide la edición original servida por HTTPS.';
    await checkSite(files, original.site);
    await checkSite(files, original.origin);

    const project = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/mundiflux`;
    const confirmTarget = async () => {
      failure = githubError;
      await verifyGitHub(sha, github);
      failure = 'Pages no confirma el proyecto de destino vacío.';
      await verifyEmptyPages(project, host, pages);
    };
    await confirmTarget();
    failure = 'No se pudieron confirmar los recursos de Pages.';
    const form = await uploadAssets(project, pages, tempRoot, files);
    await confirmTarget();
    failure = 'Carga o verificación sin confirmar. Concilia en Pages; no repitas la carga.';
    await checkSite(files, await deployOnce(project, host, pages, form));
  } catch {
    throw new ContinuityError(failure);
  }
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 2) throw new ContinuityError(contextError);
    await restoreContinuity(process.cwd());
    console.log('Continuidad v1.0.0 confirmada por HTTPS. El relevo y el registro siguen siendo manuales.');
  } catch (error) {
    console.error(error instanceof ContinuityError ? error.message : contextError);
    process.exitCode = 1;
  }
}
