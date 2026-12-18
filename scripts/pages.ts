import { hash } from 'node:crypto';
import { copyFile, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Only the generated redirect and one Kit bootstrap per page run inline.
const scripts = new Set<string>();
const updates = new Set<string>();
const files = await readdir('build', { recursive: true });
for (const name of files.filter(path => path.endsWith('index.html')).sort()) {
  const html = await readFile(join('build', name), 'utf8');
  for (const link of html.matchAll(/href="\/(updates-[a-f0-9]{64}\.zip)"/g)) updates.add(link[1]);
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (blocks.length !== 1 || html.match(/<script\b/gi)?.length !== 1) {
    throw new Error(`Revisar los scripts de ${name} antes de publicar.`);
  }
  scripts.add(`'sha256-${hash('sha256', blocks[0][1], 'base64')}'`);
}

// Verify the emitted template, even if a Kit upgrade stops invoking our preprocessor.
let announcer = false;
for (const name of files.filter(path => path.endsWith('.js'))) {
  const client = await readFile(join('build', name), 'utf8');
  const tag = client.match(/<div\b[^>]*\sid="svelte-announcer"[^>]*>/)?.[0];
  if (!tag) continue;
  announcer = tag.includes(' aria-live="assertive"') && tag.includes(' class="sr"') && !/\sstyle\s*=/.test(tag);
  break;
}
if (!announcer) throw new Error('Revisar el anunciador de SvelteKit antes de publicar.');

const policy = [
  "default-src 'none'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'none'",
  `script-src 'self' ${[...scripts].join(' ')}`,
  "style-src 'self'", "img-src 'self'", "font-src 'self'", "connect-src 'self'"
].join('; ');

// Keep the local input name, but never publish a mutable download path.
if (files.includes('updates.zip')) {
  const digest = hash('sha256', await readFile('build/updates.zip'));
  const filename = `updates-${digest}.zip`;
  if (files.includes(filename) || !updates.has(filename)) throw new Error('Invalid updates download.');
  // Kit's preview server reads its own copy, not the adapter's build directory.
  for (const dir of ['build', '.svelte-kit/output/client']) {
    const input = join(dir, 'updates.zip');
    if (hash('sha256', await readFile(input)) !== digest) throw new Error('Preview updates differ from the published archive.');
    await rename(input, join(dir, filename));
  }
}
// The download is not a Kit route. Check its final static path after adaptation.
for (const name of updates) {
  if (name !== 'updates-' + hash('sha256', await readFile(join('build', name))) + '.zip') {
    throw new Error('Invalid updates download.');
  }
}

await copyFile('LICENSE', 'build/licencia.txt');
await writeFile('build/_headers', `/*
  Content-Security-Policy: ${policy}
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache, no-transform
`);
