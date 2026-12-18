import { hash } from 'node:crypto';
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Only the generated redirect and one Kit bootstrap per page run inline.
const scripts = new Set<string>();
const files = await readdir('build', { recursive: true });
for (const name of files.filter(path => path.endsWith('index.html')).sort()) {
  const html = await readFile(join('build', name), 'utf8');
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

await copyFile('LICENSE', 'build/licencia.txt');
await writeFile('build/_headers', `/*
  Content-Security-Policy: ${policy}
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Cache-Control: no-cache, no-transform
`);
