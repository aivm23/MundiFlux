import { execFileSync } from 'node:child_process';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const site = adapter();

export default defineConfig({
  plugins: [sveltekit({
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
