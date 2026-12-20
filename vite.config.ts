import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

const site = adapter();
// Kit defaults to the build time. Keep identical builds stable and daily updates distinguishable.
const archives = globSync(['src/lib/eurofxref-hist.zip', 'static/updates.zip', 'static/updates-*.zip']).sort();
const kitVersion = [pkg.version, ...archives.map(path => hash('sha256', readFileSync(path)))].join('-');

export default defineConfig({
  plugins: [sveltekit({
    version: { name: kitVersion },
    adapter: {
      ...site,
      async adapt(builder) {
        await site.adapt(builder);
        execFileSync(process.execPath, ['scripts/pages.ts'], { stdio: 'inherit' });
      }
    },
    preprocess: {
      // Kit's live region uses a literal style attribute. Keep it accessible under strict CSP.
      markup({ content, filename }) {
        if (!filename?.endsWith('/@sveltejs/kit/src/runtime/components/root.svelte')) return;
        return { code: content.replace(/(id="svelte-announcer"[^>]*?)style="[^"]*"/, '$1class="sr"') };
      }
    }
  })],
  build: { assetsInlineLimit: 0, license: { fileName: 'avisos-terceros.txt' } }
});
