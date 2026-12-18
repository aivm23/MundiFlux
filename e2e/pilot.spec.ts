import { test, expect, type Page } from '@playwright/test';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { reconcile, type Edition } from '../scripts/pilot.ts';
import { archiveSite, PilotSite } from '../scripts/pilot-site.ts';
import { syntheticZip } from '../tests/pilot-fixture.ts';

// Build in a disposable copy with the project's installed dependencies, never the live ZIP.
async function workspace(root: string) {
  const app = join(root, 'app');
  await mkdir(app);
  for (const name of ['package.json', 'tsconfig.json', 'vite.config.ts', 'LICENSE', 'scripts/pages.ts']) {
    await cp(name, join(app, name));
  }
  await cp('static', join(app, 'static'), { recursive: true });
  await cp('src', join(app, 'src'), {
    recursive: true,
    filter: file => ['src', 'src/lib', 'src/routes', 'src/routes/[lang=locale]', 'src/routes/[lang=locale]/fx'].includes(file)
      || /\.(ts|svelte|html|css)$/.test(file)
  });
  await symlink(resolve('node_modules'), join(app, 'node_modules'), 'dir');
  return app;
}

test('build options reach Vite and help leaves the prepared site alone', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-build-'));
  try {
    const cwd = await workspace(root);
    const run = promisify(execFile);
    await writeFile(join(cwd, 'src/lib/eurofxref-hist.zip'), syntheticZip(['2025-04-15', '2025-04-16']));
    const built = await run('pnpm', ['run', 'build', '--mode', 'staging', '--sourcemap'], { cwd });
    expect(built.stdout).toMatch(/building client environment for .*staging/);
    const assets = await readdir(join(cwd, 'build/_app/immutable'), { recursive: true });
    expect(assets.some(name => name.endsWith('.js.map'))).toBe(true);
    const headers = join(cwd, 'build/_headers');
    expect(await readFile(headers, 'utf8')).toContain('Content-Security-Policy:');
    await writeFile(headers, 'verified');
    const help = await run('pnpm', ['run', 'build', '--help'], { cwd });
    expect(help.stdout).toContain('--sourcemap');
    expect(await readFile(headers, 'utf8')).toBe('verified');
    await expect(run('pnpm', ['run', 'build', '--invalid-build-option'], { cwd }))
      .rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Unknown option') });
    expect(await readFile(headers, 'utf8')).toBe('verified');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

async function build(app: string, backup: string, edition: Edition) {
  await writeFile(join(app, 'src/lib/eurofxref-hist.zip'), edition.bytes);
  await promisify(execFile)('pnpm', ['build'], { cwd: app });
  return archiveSite(edition, join(app, 'build'), backup);
}

async function verify(page: Page, edition: Edition, es: string, en: string) {
  for (const lang of ['es', 'en']) {
    await page.goto('/' + lang + '/fx/');
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('dialog small')).toHaveText('SHA-256: ' + edition.id);
    await expect(page.getByTestId('change')).toHaveText(lang === 'es' ? es : en);
  }
}

test('local pilot: overlapping releases and full restoration from an independently verified copy', async ({ page, baseURL }) => {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-pilot-'));
  try {
    const app = await workspace(root);
    // Enough synthetic history for Vite to emit the original as a separate asset.
    const days = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2025, 0, 6 + i)))
      .filter(day => day.getUTCDay() % 6 !== 0).map(day => day.toISOString().slice(0, 10));
    const prior = days.slice(0, -1);
    const a = await reconcile(undefined, prior, async () => syntheticZip(prior));
    const backupA = await build(app, join(root, 'A'), a);
    const site = new PilotSite();
    const activateFirst = site.prepare(backupA);
    activateFirst();
    const stateA = { generation: 1, edition: a.id, cutoff: prior.at(-1) };
    expect(site.state).toEqual(stateA);

    // A cached document must still find its own scripts, styles and ZIP after the switch.
    let cached: Buffer | undefined;
    const errors: string[] = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const path = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
      const document = route.request().isNavigationRequest() ? cached : undefined;
      const body = url.origin === baseURL ? document ?? site.read(path) : undefined;
      if (!body) {
        errors.push(path);
        return route.abort();
      }
      const types: Record<string, string> = {
        js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml',
        woff2: 'font/woff2', zip: 'application/zip', json: 'application/json'
      };
      return route.fulfill({ body, contentType: types[path.split('.').at(-1)!] });
    });
    await verify(page, a, '0,00 %', '0.00%');
    const htmlA = site.read('/es/fx/index.html')!;
    await expect(reconcile(a, days, async () => a.bytes)).rejects.toThrow('Falta la sesión prevista');
    expect(site.state).toEqual(stateA);
    expect(site.read('/es/fx/index.html')!.equals(htmlA)).toBe(true);

    const b = await reconcile(a, days, async () => syntheticZip(days, '0.9600'));
    const backupB = await build(app, join(root, 'B'), b);
    const c = await reconcile(a, days, async () => syntheticZip(days, '0.9800'));
    // Observe the public choose callback in C only, before the URL hides implicit endpoints.
    const fx = join(app, 'src/routes/[lang=locale]/fx');
    await rename(join(fx, 'Explorer.svelte'), join(fx, 'Original.svelte'));
    await writeFile(join(fx, 'Explorer.svelte'), `
      <script>
        import Explorer from './Original.svelte';
        let { choose, ...props } = $props();
        let emitted = $state();
      </script>
      <Explorer {...props} choose={next => { emitted = next; choose(next); }} />
      <output data-testid="selection">{emitted ? JSON.stringify([emitted.at, Object.hasOwn(emitted, 'end'), emitted.end]) : ''}</output>
    `);
    const backupC = await build(app, join(root, 'C'), c);
    await rm(app, { recursive: true });
    const promote = site.prepare(backupB);
    const stale = site.prepare(backupC);
    expect(site.state).toEqual(stateA);
    await verify(page, a, '0,00 %', '0.00%');
    // Preview only B's document: all its subresources must already be on the bridge.
    cached = await readFile(join(root, 'B/en/fx/index.html'));
    await page.goto('/en/fx/');
    await expect(page.getByTestId('change')).toHaveText('+4.17%');
    // A preview served before activation must still resolve its assets afterwards.
    const previewC = await readFile(join(root, 'C/en/fx/index.html'));
    cached = previewC;
    await page.goto('/en/fx/');
    await expect(page.getByTestId('change')).toHaveText('+2.04%');
    for (const at of [days.length - 2, days.length - 1]) {
      await page.getByRole('button', { name: 'Choose dates' }).click();
      await page.getByLabel('To', { exact: true }).fill(days[at]);
      await page.getByRole('button', { name: 'Apply dates' }).click();
      const expected = at === days.length - 1 ? [at, false, null] : [at, true, at];
      await expect(page.getByTestId('selection')).toHaveText(JSON.stringify(expected));
    }
    expect(site.state).toEqual(stateA);
    promote();
    expect(stale).toThrow('Generación obsoleta');
    const stateB = { generation: 2, edition: b.id, cutoff: days.at(-1) };
    expect(site.state).toEqual(stateB);
    await page.reload();
    await expect(page.locator('dialog small')).toHaveText('SHA-256: ' + c.id);
    await expect(page.getByTestId('change')).toHaveText('+2.04%');
    cached = undefined;
    await verify(page, b, '+4,17 %', '+4.17%');
    cached = htmlA;
    await page.goto('/es/fx/');
    await expect(page.getByTestId('change')).toHaveText('0,00 %');
    cached = undefined;

    const htmlB = site.read('/en/fx/index.html')!;
    const restore = site.restore(backupA);
    expect(site.state).toEqual(stateB);
    restore();
    expect(site.state).toEqual({ ...stateA, generation: 3 });
    await verify(page, a, '0,00 %', '0.00%');
    cached = htmlB;
    await page.goto('/en/fx/');
    await expect(page.getByTestId('change')).toHaveText('+4.17%');
    expect(errors).toEqual([]);

    await writeFile(join(root, 'B/en/fx/index.html'), 'damaged copy');
    expect(() => site.prepare(backupB)).toThrow('Copia no íntegra');
    expect(site.state).toEqual({ ...stateA, generation: 3 });
    expect(site.read('/es/fx/index.html')!.equals(htmlA)).toBe(true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
