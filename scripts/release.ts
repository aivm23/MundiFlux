import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { constants, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { unzipSync, zipSync } from 'fflate';

const repo = 'aivm23/MundiFlux';
const site = 'https://mundiflux.com';
const stamp = '.svelte-kit/mundiflux-verified.json';
const required = ['index.html', 'es/fx/index.html', 'en/fx/index.html', '404.html', '_headers',
  'licencia.txt', 'avisos-terceros.txt', 'manrope-OFL.txt', 'mundiflux.svg', 'aivm23-logo.svg', 'aivm23-logo-fondo-claro.svg'];

function git(root: string, ...args: string[]) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function stagedTree(root: string) {
  if (git(root, 'diff', '--name-only') || git(root, 'ls-files', '--others', '--exclude-standard')) {
    throw Error('Prepara los cambios que quieres probar con git add.');
  }
  return git(root, 'write-tree');
}

function snapshot(root: string) {
  const tag = 'v' + JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  if (!/^v\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(tag)) throw Error('Versión no válida.');
  const dir = join(root, 'build');
  if (lstatSync(dir).isSymbolicLink()) throw Error('No publicar enlaces simbólicos.');
  const files = new Map<string, Buffer>();
  for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort()) {
    const path = join(dir, name);
    const info = lstatSync(path);
    if (info.isDirectory()) continue;
    const asset = /^_app\/immutable\/(assets|entry|nodes|chunks)\/[\w+.-]+\.(js|css|woff2|zip)$/.test(name);
    const data = ['_app/version.json', 'es/fx/__data.json', 'en/fx/__data.json'].includes(name);
    if (!info.isFile() || !(asset || data || required.includes(name))) throw Error(`Archivo no publicable: ${name}`);
    files.set(name, readFileSync(path));
  }
  for (const name of required) if (!files.get(name)?.length) throw Error(`Falta ${name}.`);
  const zip = [...files.keys()].filter(name => name.endsWith('.zip'));
  const original = readFileSync(join(root, 'src/lib/eurofxref-hist.zip'));
  if (zip.length !== 1 || !files.get(zip[0])!.equals(original)) throw Error('El ZIP no coincide con la edición local.');
  for (const lang of ['es', 'en']) {
    const html = files.get(`${lang}/fx/index.html`)!;
    if (!html.includes(`MundiFlux ${tag} · MF11`) || !html.includes(hash('sha256', original))) {
      throw Error('La versión o la edición no coincide con el HTML.');
    }
  }
  const sums = [...files].map(([name, bytes]) => `${hash('sha256', bytes)}  build/${name}\n`).join('');
  return { tag, files, sums, seal: hash('sha256', sums) };
}

export function prepare(root: string) {
  rmSync(join(root, stamp), { force: true });
  const tree = stagedTree(root);
  const work = mkdtempSync(join(tmpdir(), 'mundiflux-verify-'));
  try {
    // Read the immutable index snapshot, not the checkout or a later state of the index.
    const entries = git(root, 'ls-tree', '-rz', tree);
    for (const entry of entries.split('\0').filter(Boolean)) {
      const match = /^(100644|100755) blob ([a-f0-9]+)\t(.+)$/s.exec(entry);
      if (!match) throw Error('La entrega solo admite archivos normales de Git.');
      const [, mode, oid, name] = match;
      const file = join(work, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, execFileSync('git', ['cat-file', 'blob', oid], { cwd: root }),
        { mode: mode === '100755' ? 0o755 : 0o644, flag: 'wx' });
    }
    cpSync(join(root, 'node_modules'), join(work, 'node_modules'), { recursive: true, verbatimSymlinks: true });
    const original = 'src/lib/eurofxref-hist.zip';
    copyFileSync(join(root, original), join(work, original), constants.COPYFILE_EXCL);
    const run = (...args: string[]) => execFileSync('pnpm', args, { cwd: work, stdio: 'inherit' });
    run('test');
    run('check');
    run('build');
    const { tag, seal } = snapshot(work);
    run('exec', 'playwright', 'test', '--project=chromium');
    if (tree !== stagedTree(root) || snapshot(work).seal !== seal) throw Error('La entrega cambió durante las pruebas.');
    mkdirSync(join(root, '.svelte-kit'), { recursive: true });
    rmSync(join(root, 'build'), { recursive: true, force: true });
    cpSync(join(work, 'build'), join(root, 'build'), { recursive: true });
    if (snapshot(root).seal !== seal) throw Error('La copia de la entrega no coincide.');
    writeFileSync(join(root, stamp), JSON.stringify({ tree, tag, seal }));
    console.log('Entrega verificada:', tag, seal);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function backupSite(backup: string, { tag, files, sums }: ReturnType<typeof snapshot>) {
  const dir = join(backup, tag);
  const name = `MundiFlux-${tag}.zip`;
  const entries = Object.fromEntries([...files].map(([path, bytes]) => ['build/' + path, bytes]));
  entries.SHA256SUMS = Buffer.from(sums);
  const archive = zipSync(entries, { mtime: new Date(2000, 0, 1) });
  const digest = hash('sha256', archive);
  const check = `${digest}  ${name}\n`;
  if (realpathSync(backup) !== resolve(backup)) throw Error('El respaldo no admite enlaces simbólicos.');
  for (const path of [dir, join(dir, name), join(dir, name + '.sha256')]) {
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('El respaldo no admite enlaces simbólicos.');
  }
  if (!existsSync(dir)) {
    mkdirSync(dir, { mode: 0o700 });
    writeFileSync(join(dir, name), archive, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(dir, name + '.sha256'), check, { flag: 'wx', mode: 0o600 });
  }
  const stored = readFileSync(join(dir, name));
  if (hash('sha256', stored) !== digest || readFileSync(join(dir, name + '.sha256'), 'utf8') !== check) {
    throw Error('La copia existente no coincide. No se sobrescribirá.');
  }
  const copy = unzipSync(stored);
  for (const [path, bytes] of Object.entries(entries)) {
    if (!bytes.equals(copy[path])) throw Error(`No se pudo restaurar ${path}.`);
  }
  return digest;
}

async function checkSite(files: Map<string, Buffer>) {
  const headers = files.get('_headers')!.toString().trim().split('\n').slice(1);
  for (const [name, bytes] of files) {
    if (name === '_headers') continue;
    const missing = name === '404.html';
    const paths = missing ? ['pagina-inexistente', 'es/fx/recurso-ausente.js'] : [name.replace(/index\.html$/, '')];
    for (const path of paths) {
      const response = await fetch(`${site}/${path}`, { redirect: 'manual' });
      if (response.status !== (missing ? 404 : 200)) throw Error(`HTTP ${response.status}: /${path}`);
      if (!bytes.equals(Buffer.from(await response.arrayBuffer()))) throw Error(`Contenido distinto: /${path}`);
      if (name.endsWith('.html')) {
        for (const rule of headers) {
          const [key, value] = rule.trim().split(': ');
          // Pages forces no-store on custom 404 responses, independently of _headers.
          const expected = missing && key === 'Cache-Control' ? 'no-store' : value;
          if (response.headers.get(key) !== expected) throw Error(`Cabecera distinta: ${key}`);
        }
      }
    }
  }
}

export async function release(root: string, backup: string) {
  const bundle = snapshot(root);
  const { tag, files, seal } = bundle;
  const proof = JSON.parse(readFileSync(join(root, stamp), 'utf8'));
  const sha = git(root, 'rev-parse', 'HEAD');
  if (git(root, 'status', '--porcelain') || proof.tree !== git(root, 'rev-parse', 'HEAD^{tree}') ||
    proof.seal !== seal || proof.tag !== tag || git(root, 'rev-parse', `${tag}^{commit}`) !== sha) {
    throw Error('HEAD, la etiqueta y la entrega verificada deben coincidir.');
  }
  const remote = git(root, 'ls-remote', `https://github.com/${repo}.git`, 'refs/heads/main', `refs/tags/${tag}^{}`).split('\n');
  if (!remote.includes(`${sha}\trefs/heads/main`) || !remote.includes(`${sha}\trefs/tags/${tag}^{}`)) {
    throw Error('Publica primero main y la etiqueta anotada en GitHub.');
  }
  const archive = backupSite(backup, bundle);
  const temp = mkdtempSync(join(tmpdir(), 'mundiflux-release-'));
  function post(path: string, data: object) {
    return JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com', '--method', 'POST',
      `repos/${repo}/deployments${path}`, '--input', '-'], { cwd: temp, input: JSON.stringify(data), encoding: 'utf8' }));
  }
  try {
    // Upload only the checked bytes, never the live working tree or its Functions directory.
    for (const [name, bytes] of files) {
      const file = join(temp, 'build', name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
    const history = JSON.parse(execFileSync('wrangler', ['pages', 'deployment', 'list', '--project-name', 'mundiflux',
      '--environment', 'production', '--json'], { cwd: temp, encoding: 'utf8', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } }));
    if (!history[0]?.Deployment?.endsWith('.mundiflux.pages.dev')) throw Error('Proyecto de Pages no confirmado.');
    const { id, sha: recorded } = post('', { ref: sha, environment: 'production', auto_merge: false,
      production_environment: true, description: `MundiFlux ${tag}`, payload: { version: tag, archive_sha256: archive } });
    if (!Number.isSafeInteger(id) || recorded !== sha) throw Error('GitHub no confirmó el despliegue.');
    console.log(`GitHub Deployments: ${id}`);
    const statuses = `/${id}/statuses`;
    if (post(statuses, { state: 'in_progress' }).state !== 'in_progress') throw Error('GitHub no confirmó el inicio.');
    let url: string;
    try {
      const output = join(temp, 'wrangler.ndjson');
      execFileSync('wrangler', ['pages', 'deploy', 'build', '--project-name', 'mundiflux', '--branch', 'main',
        '--commit-hash', sha, '--commit-message', `MundiFlux ${tag}`], {
        cwd: temp, stdio: 'inherit', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_OUTPUT_FILE_PATH: output }
      });
      const event = readFileSync(output, 'utf8').trim().split('\n').map(line => JSON.parse(line))
        .find(item => item.type === 'pages-deploy' && item.pages_project === 'mundiflux');
      if (!/^https:\/\/[a-z0-9-]+\.mundiflux\.pages\.dev$/.test(event?.url)) throw Error('Entrega de Pages no confirmada.');
      url = event.url;
      console.log(url);
      await checkSite(files);
    } catch (error) {
      try {
        post(statuses, { state: 'failure', description: 'Falló la carga o la verificación pública.' });
      } catch (report) {
        throw new AggregateError([error, report], 'También falló el aviso a GitHub.');
      }
      throw error;
    }
    const final = post(statuses, { state: 'success', environment_url: site, log_url: url, description: `${tag} · HTTPS verificado` });
    if (final.state !== 'success') throw Error('GitHub no confirmó el estado final.');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw Error('Usa pnpm run verify o pnpm run release sin argumentos adicionales.');
  if (process.argv[2] === 'verify') prepare(process.cwd());
  else if (process.argv[2] === 'release') await release(process.cwd(), join(homedir(), 'Nextcloud/Proyectos/MundiFlux/Produccion'));
  else throw Error('Usa pnpm run verify o pnpm run release.');
}
