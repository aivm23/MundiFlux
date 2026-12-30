import { test, expect, type Page } from '@playwright/test';
import { execFile } from 'node:child_process';
import { hash } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, readdir, readFile, readlink, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { unzipSync, zipSync } from 'fflate';
import { createServer, type ViteDevServer } from 'vite';
import { checkCutoff, reconcile, type Edition } from '../scripts/pilot.ts';
import { archiveSite, PilotSite } from '../scripts/pilot-site.ts';
import { digest, identifyHistory } from '../src/lib/ecb.ts';
import { editionId } from '../src/lib/updates.ts';
import { encode } from '../src/lib/view.ts';
import { syntheticZip } from '../tests/pilot-fixture.ts';
import { marketFixture } from '../tests/market-fixture.ts';
import { readMarketFiles, writeMarketFiles } from '../scripts/marketFiles.ts';
import { marketKeys } from '../scripts/markets.ts';
import { dailyZip, recentXml } from '../tests/updates-fixture.ts';
import { chooseObservation } from './observation.ts';

// Build in a disposable copy with the project's installed dependencies, never the live ZIP.
async function workspace(root: string, dependencies = 'node_modules') {
  const app = join(root, 'app');
  await mkdir(app);
  for (const name of ['package.json', 'tsconfig.json', 'vite.config.ts', 'LICENSE']) {
    await cp(name, join(app, name));
  }
  for (const script of ['pages', 'edition', 'marketFiles', 'markets', 'capital', 'credit', 'eurosystem', 'treasury', 'sourceCsv']) {
    const name = `scripts/${script}.ts`;
    await cp(name, join(app, name));
  }
  await cp('static', join(app, 'static'), {
    recursive: true,
    filter: file => !/\/updates(?:-[a-f0-9]{64})?\.zip$/.test(resolve(file))
  });
  await cp('src', join(app, 'src'), {
    recursive: true,
    filter: file => ['src', 'src/lib', 'src/routes', 'src/routes/[lang=locale]',
      'src/routes/[lang=locale]/fx', 'src/routes/[lang=locale]/capital', 'src/routes/[lang=locale]/liquidity'].includes(file)
      || /\.(ts|svelte|html|css)$/.test(file)
  });
  // The same three months and balance session in every rehearsal, even after provider revisions.
  const markets = marketFixture();
  const flow = (assetsTenths: number, liabilitiesTenths: number) => ({ assetsTenths, liabilitiesTenths });
  markets.portfolio.data = JSON.stringify([
    { month: '2026-08', total: flow(491948, 0), equity: flow(491948, 0), debt: flow(0, 0) },
    { month: '2026-09', total: flow(0, 281474), equity: flow(0, 281474), debt: flow(0, 0) },
    { month: '2026-10', total: flow(558524, 1049858), equity: flow(435787, 450927), debt: flow(122736, 598931) }
  ]);
  const date = '2026-12-23';
  markets.balances.through = markets.rates.through = date;
  markets.balances.data = JSON.stringify([{ date, currentAccounts: 437111, reserveRequirements: 177218,
    depositFacility: 1798372, marginalLendingFacility: 215, excessLiquidity: 2058050 }]);
  markets.rates.data = JSON.stringify({ depositFacility: [[date, '2.75']], estr: [[date, '2.697']] });
  writeMarketFiles(app, Buffer.from(JSON.stringify(markets)));
  if (!(await lstat(dependencies)).isDirectory()) throw new Error('Expected a physical node_modules directory');
  // Only relative links inside the dependency tree are safe to reproduce in another workspace.
  const modules = await realpath(dependencies);
  await cp(modules, join(app, 'node_modules'), {
    recursive: true,
    verbatimSymlinks: true,
    async filter(file) {
      if (['$app', '.vite', '.vite-temp', '.vitest-cache'].includes(basename(file))) return false;
      if (!(await lstat(file)).isSymbolicLink()) return true;
      const target = await readlink(file);
      if (isAbsolute(target) || !resolve(dirname(file), target).startsWith(modules + sep)
          || !(await realpath(file)).startsWith(modules + sep)) {
        throw new Error(`External dependency link: ${relative(modules, file)}.`);
      }
      return true;
    }
  });
  return app;
}

for (const absolute of [true, false]) {
  test(`workspace rejects an ${absolute ? 'absolute' : 'outward relative'} dependency link`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'mundiflux-link-'));
    try {
      const modules = join(root, 'node_modules');
      const sibling = join(root, 'node_modules-other');
      await mkdir(modules);
      await mkdir(sibling);
      const marker = join(sibling, 'package.json');
      const original = '{"name":"local-link-probe"}';
      await writeFile(marker, original);
      await symlink(absolute ? sibling : '../node_modules-other', join(modules, 'local-link-probe'), 'dir');
      await expect(workspace(root, modules)).rejects.toThrow(/^External dependency link: local-link-probe\.$/);
      expect(await readFile(marker, 'utf8')).toBe(original);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}

type TicAmounts = readonly [number, number, number, number];
type TicRow = { name: string; code: string; month: string; buys: TicAmounts; sells: TicAmounts };

async function writeTicTables(app: string, rows: TicRow[]) {
  const local = join(app, 'tic-local');
  await mkdir(local);
  const columns = (field: string) => ['total', 'treas', 'agcy', 'corp', 'eqty'].map(k => `for_lt_${k}_${field}`);
  const withTotal = (values: readonly number[]) => [values.reduce((sum, value) => sum + value, 0), ...values];
  const table = (id: 1 | 4, fields: string[]) => [
    `Table ${id}: Test`, 'Millions of dollars', '', '', '', '', '', '',
    ['country', 'country_code', 'date', ...fields].join('\t'),
    ...rows.map(({ name, code, month, buys, sells }) => [name, code, month, ...(id === 4
      ? [...withTotal(buys), ...withTotal(sells)] // US sales are foreign purchases.
      : withTotal(buys.map((value, i) => value - sells[i]))
    )].join('\t'))
  ].join('\n');
  await writeFile(join(local, 'slt_table4.txt'), table(4, [...columns('sale'), ...columns('pur')]));
  await writeFile(join(local, 'slt_table1.txt'), table(1, columns('net')));
}

test('a development NODE_ENV never embeds local TIC figures in static output', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-tic-'));
  try {
    const cwd = await workspace(root);
    await writeFile(join(cwd, 'src/lib/eurofxref-hist.zip'), syntheticZip(['2025-04-15', '2025-04-16']));
    await writeTicTables(cwd, [{
      name: 'Grand Total', code: '99996', month: '2023-02', buys: [9876543, 0, 0, 0], sells: [0, 0, 0, 0]
    }]);
    await promisify(execFile)('pnpm', ['build'], { cwd, env: { ...process.env, NODE_ENV: 'development' } });
    for (const lang of ['es', 'en']) {
      const dir = join(cwd, 'build', lang, 'capital');
      const html = await readFile(join(dir, 'index.html'), 'utf8');
      expect(html).toContain(lang === 'es' ? 'Ejemplo sintético' : 'Synthetic example');
      expect(await readFile(join(dir, '__data.json'), 'utf8')).not.toContain('9876543');
    }
    // A deferred import can leak the fixture even when the prerendered pages are clean.
    const leaked: string[] = [];
    const output = join(cwd, 'build');
    for (const entry of await readdir(output, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = join(entry.parentPath, entry.name);
      if (/9[.,]?876[.,]?543/.test(await readFile(path, 'utf8'))) leaked.push(path);
    }
    expect(leaked).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('local TIC selector changes the figures while keeping the Capital filters at 320 px', async ({ page }) => {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-tic-dev-'));
  const previousCwd = process.cwd();
  const nodeEnv = process.env.NODE_ENV;
  let server: ViteDevServer | undefined;
  try {
    const cwd = await workspace(root);
    await writeFile(join(cwd, 'src/lib/eurofxref-hist.zip'), syntheticZip(['2025-04-15', '2025-04-16']));
    await writeTicTables(cwd, Array.from({ length: 8 }, (_, i): TicRow[] => {
      const month = `2023-0${i + 2}`;
      // Exercise eight-digit gross amounts without changing the net.
      const gross = month === '2023-06' ? 12_345_600 : 0;
      return [
        { name: 'Grand Total', code: '99996', month, buys: [gross + 100 + i, 0, 0, 40], sells: [gross + 30, 0, 0, 5] },
        { name: 'Japan', code: '42609', month, buys: [10 + i, 0, 0, 4], sells: [month === '2023-04' ? 6 : 8, 0, 0, 1] },
        { name: 'Canada', code: '29998', month, buys: [20 + i, 0, 0, 8], sells: [12, 0, 0, 4] },
        // Reconciles in both tables, but exceeds aggregate sales for equities only.
        { name: 'Switzerland', code: '12688', month, buys: [1, 0, 0, 7], sells: [1, 0, 0, 6] }
      ];
    }).flat());

    // The real loader resolves tic-local relative to the Playwright worker's cwd.
    process.chdir(cwd);
    server = await createServer({
      root: cwd, configLoader: 'native', cacheDir: join(cwd, '.svelte-kit/vite'),
      server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false }
    });
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === 'string') throw new Error('Expected a local TCP address');
    await page.setViewportSize({ width: 320, height: 680 });

    for (const lang of ['es', 'en']) {
      const es = lang === 'es';
      const response = await page.goto(`http://127.0.0.1:${address.port}/${lang}/capital/`);
      expect(response?.status()).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      const select = page.getByRole('combobox', { name: es ? 'Contraparte TIC' : 'TIC counterparty' });
      await expect(select.locator('option')).toHaveText(es ? ['Total exterior', 'Japón', 'Canadá']
        : ['Foreign aggregate', 'Japan', 'Canada']);
      await expect(select).toHaveValue('');
      const unavailable = es ? 'No se muestran las contrapartes con meses incompletos o discrepancias en las cifras.'
        : 'Counterparties with missing months or discrepancies between the figures are not shown.';
      await expect(page.getByText(unavailable, { exact: true })).toBeVisible();
      await expect(select).toHaveAccessibleDescription(unavailable);

      const period = page.getByRole('button', { name: '6M', exact: true });
      const instrument = page.getByRole('button', { name: es ? 'Bonos del Tesoro' : 'Treasury bonds and notes', exact: true });
      const tableButton = page.getByRole('button', { name: es ? 'Tabla' : 'Table', exact: true });
      await period.click();
      await instrument.click();
      await tableButton.click();
      const slider = page.getByRole('slider');
      await slider.press('ArrowLeft');
      await slider.press('ArrowLeft');
      const table = page.getByRole('table');
      const july = table.getByRole('row').filter({
        has: page.getByRole('button', { name: /^jul.*2023$/i, pressed: true })
      });
      await expect(july.getByRole('cell')).toHaveText(['105', '30', '+75']);

      const month = page.getByRole('button', { name: es ? /^Mes de comparación/ : /^Comparison month/ });
      await chooseObservation(month, '2023-04');
      const comparison = page.getByRole('region', { name: es ? 'Comparación de meses' : 'Monthly comparison' });
      const figures = comparison.locator('[data-value]:visible');
      const aggregate = async () => {
        await expect(comparison).toContainText(es ? 'Total exterior' : 'Foreign aggregate');
        await expect(figures).toHaveText(['102', '105', '+3', '30', '30', '0', '+72', '+75', '+3']);
      };
      await aggregate();
      await period.press('Shift+Tab');
      await expect(select).toBeFocused();
      await select.press('ArrowDown');
      await expect(select).toHaveValue('JP');
      const scope = es
        ? 'La contraparte registrada en el TIC no identifica necesariamente al inversor final ni su residencia.'
        : 'The counterparty recorded in TIC does not necessarily identify the ultimate investor or their residence.';
      await expect(select).toHaveAccessibleDescription(`${scope} ${unavailable}`);
      await expect(page.getByText(scope, { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(july.getByRole('cell')).toHaveText(['15', '8', '+7']);
      // Japan: purchases +3 and sales +2 between April and July, so the net rose by 1.
      await expect(comparison).toContainText(es ? 'Japón' : 'Japan');
      await expect(figures).toHaveText(['12', '15', '+3', '6', '8', '+2', '+6', '+7', '+1']);
      await expect(period).toHaveAttribute('aria-pressed', 'true');
      await expect(instrument).toHaveAttribute('aria-pressed', 'true');
      await expect(tableButton).toHaveAttribute('aria-pressed', 'true');
      await expect(table.locator('tbody tr')).toHaveCount(6);

      // The source describes the full local file, not the six filtered months.
      await page.getByText(es ? 'Datos de la fuente' : 'Source details', { exact: true }).press('Enter');
      const details = page.locator('main details[open]');
      await expect(details).toContainText(es ? '8 meses de compras y ventas' : '8 months of long-term purchases and sales');
      await expect(details.locator('time')).toHaveText(es ? ['feb 2023', 'sept 2023'] : ['Feb 2023', 'Sept 2023']);
      await expect(details).toContainText(es ? 'No se han verificado fechas' : 'Release, update and local capture dates are not verified');
      await page.evaluate(async () => { await document.fonts.ready; });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

      await select.press('ArrowUp');
      await expect(select).toHaveValue('');
      await expect(july.getByRole('cell')).toHaveText(['105', '30', '+75']);
      await aggregate();
      await chooseObservation(month, '2023-06');
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await expect(figures.first()).toHaveText(es ? '12.345.704' : '12,345,704');
      expect(await figures.evaluateAll(values => values.filter(el => {
        const text = document.createRange();
        text.selectNodeContents(el);
        const [box, ...rest] = text.getClientRects();
        return rest.length || box.left < 0 || box.right > innerWidth;
      }).map(el => el.textContent))).toEqual([]);
      await page.getByRole('button', { name: es ? 'Metodología' : 'Methodology' }).press('Enter');
      await expect(page.getByRole('dialog')).toContainText(scope);
    }
  } finally {
    try {
      await server?.close();
    } finally {
      process.chdir(previousCwd);
      if (nodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = nodeEnv;
      await rm(root, { recursive: true, force: true });
    }
  }
});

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
  const markets = readMarketFiles(app);
  await promisify(execFile)('pnpm', ['build'], { cwd: app });
  const archive = archiveSite(edition, join(app, 'build'), backup, markets);
  expect(archive.edition).toBe(hash('sha256', edition.id + '\n' + hash('sha256', markets)));
  return archive;
}

async function verify(page: Page, site: PilotSite, edition: Edition, [es, en]: [string, string], syntheticPortfolio = false) {
  for (const lang of ['es', 'en']) {
    const spanish = lang === 'es';
    async function visit(section: 'fx' | 'capital' | 'liquidity') {
      const path = `/${lang}/${section}/`;
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.getByRole('navigation').locator('a[aria-current="page"]')).toHaveAttribute('href', path);
    }

    await visit('fx');
    await expect(page.locator('meta[name="mundiflux-edition"]')).toHaveAttribute('content', site.state.edition);
    await expect(page.locator('dialog small')).toHaveText('SHA-256: ' + edition.id);
    const download = page.locator('dialog a[download]');
    await expect(download).toHaveCount(1);
    const zip = new URL((await download.getAttribute('href'))!, page.url());
    expect(zip.origin).toBe(new URL(page.url()).origin);
    expect(site.read(zip.pathname)).toEqual(Buffer.from(edition.bytes));
    const cutoff = page.locator('.asof time');
    await expect(cutoff).toBeVisible();
    await expect(cutoff).toHaveAttribute('datetime', edition.sessions.at(-1)!.date);
    await expect(page.getByTestId('change')).toHaveText(spanish ? es : en);
    // These editions contain 2025 only. No empty event landmark, even without CSS.
    await expect(page.locator('section[aria-labelledby="events-title"], #events-title')).toHaveCount(0);

    const effective = page.getByRole('button', { name: spanish ? 'Tipos efectivos' : 'Effective exchange rates', exact: true });
    await effective.press('Enter');
    const bis = page.getByRole('dialog', { name: spanish ? 'Tipos de cambio efectivos del BIS' : 'BIS effective exchange rates' });
    await expect(bis.getByRole('button', { name: spanish ? /Elegir meses/ : /Choose months/ }))
      .toContainText(spanish ? 'nov 2025 – nov 2026' : 'Nov 2025 – Nov 2026');
    await expect(bis.getByRole('row', { name: /^EUR/ })).toContainText(spanish ? /−3,10\s%.*−2,97\s%/ : /−3\.10%.*−2\.97%/);
    await page.keyboard.press('Escape');
    await expect(effective).toBeFocused();

    await visit('capital');
    const portfolioTitle = spanish ? 'Cartera de la eurozona' : 'Euro area portfolio flows';
    await page.getByRole('button', { name: portfolioTitle, exact: true }).press('Enter');
    const portfolio = page.getByRole('dialog', { name: portfolioTitle });
    const endingMonth = portfolio.getByRole('button', { name: spanish ? /^Mes de cierre:/ : /^Ending month:/ });
    await expect(endingMonth).toHaveText(spanish ? 'oct 2026' : 'Oct 2026');
    const month = portfolio.getByRole('table', { name: spanish ? 'oct 2026 Millones de euros' : 'Oct 2026 EUR millions' });
    await expect(month).toBeVisible();
    // B adds a synthetic EUR 1,000 million to total assets, not liabilities or the other instruments.
    await expect(month.getByRole('cell')).toHaveText(spanish ? [
      syntheticPortfolio ? '+56.852,4' : '+55.852,4', '+104.985,8', syntheticPortfolio ? '−48.133,4' : '−49.133,4',
      '+43.578,7', '+45.092,7', '−1.514,0', '+12.273,6', '+59.893,1', '−47.619,5'
    ] : [
      syntheticPortfolio ? '+56,852.4' : '+55,852.4', '+104,985.8', syntheticPortfolio ? '−48,133.4' : '−49,133.4',
      '+43,578.7', '+45,092.7', '−1,514.0', '+12,273.6', '+59,893.1', '−47,619.5'
    ]);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: portfolioTitle, exact: true })).toBeFocused();

    // B changes October, but the earlier episode must still use August and September.
    const episodeTitle = spanish ? 'Septiembre de 2026' : 'September 2026';
    await page.getByRole('button', { name: episodeTitle, exact: true }).press('Enter');
    const episode = page.getByRole('dialog', { name: episodeTitle, exact: true });
    const balances = episode.getByRole('row', { name: spanish ? /^Saldo neto/ : /^Net balance/ });
    await expect(balances.getByRole('cell')).toHaveText(spanish
      ? ['+49.194,8', '−28.147,4'] : ['+49,194.8', '−28,147.4']);

    await visit('liquidity');
    const bankTitle = spanish ? 'Liquidez bancaria' : 'Bank liquidity';
    await page.getByRole('button', { name: bankTitle, exact: true }).press('Enter');
    const bank = page.getByRole('dialog', { name: bankTitle });
    const session = bank.getByRole('table', { name: spanish ? /23 dic 2026/ : /23 Dec 2026/ });
    await expect(session).toBeVisible();
    await expect(session.getByRole('cell')).toHaveText(spanish
      ? ['2.058.050', '437.111', '177.218', '1.798.372', '215', '2.058.050']
      : ['2,058,050', '437,111', '177,218', '1,798,372', '215', '2,058,050']);
    const rates = bank.getByRole('region', { name: spanish ? 'Tipos a un día' : 'Overnight rates' });
    await expect(rates.locator('time')).toHaveAttribute('datetime', '2026-12-23');
    await expect(rates.locator('time')).toHaveText(spanish ? '23 dic 2026' : '23 Dec 2026');
    await expect(rates.locator('dd')).toHaveText(spanish ? ['2,697 %', '2,750 %', '−5,3 pb'] : ['2.697%', '2.750%', '−5.3 bp']);
  }
}

test('local pilot: overlapping releases and full restoration from an independently verified copy', async ({ page, baseURL }) => {
  test.slow(); // Four builds and five bilingual walkthroughs share one release history.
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
    const versionPath = '/_app/version.json';
    const activateFirst = site.prepare(backupA);
    activateFirst();
    const stateA = { generation: 1, edition: backupA.edition, cutoff: prior.at(-1) };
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
        errors.push(url.href);
        return route.abort();
      }
      const types: Record<string, string> = {
        js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml',
        woff2: 'font/woff2', zip: 'application/zip', json: 'application/json'
      };
      return route.fulfill({ body, contentType: types[path.split('.').at(-1)!] });
    });
    await verify(page, site, a, ['0,00 %', '0.00%']);
    const htmlA = site.read('/es/fx/index.html')!;
    const versionA = site.read(versionPath)!.toString();
    expect(checkCutoff(a, days)).toEqual({ status: 'late', missing: [days.at(-1)] });
    const missingSession = `Falta la sesión prevista: ${days.at(-1)}.`;
    await expect(reconcile(a, days, async () => a.bytes)).rejects.toThrow(missingSession);
    // A row with no CHF quote cannot advance the common cutoff either.
    await expect(reconcile(a, days, async () => syntheticZip(days, 'N/A'))).rejects.toThrow(missingSession);
    await expect(reconcile(a, prior, async () => syntheticZip(prior, '0.9900')))
      .rejects.toThrow(`Revisión en cuarentena: CHF, ${prior.at(-1)}, 1.0000 → 0.9900.`);
    expect(site.state).toEqual(stateA);
    expect(site.read(versionPath)!.toString()).toBe(versionA);
    expect(site.read('/es/fx/index.html')!.equals(htmlA)).toBe(true);

    const b = await reconcile(a, days, async () => syntheticZip(days, '0.9600'));
    const backupPreview = await build(app, join(root, 'B-original-portfolio'), b);
    const portfolioPath = join(app, 'src/lib/markets/portfolio.json');
    const originalPortfolio = await readFile(portfolioPath);
    const portfolio = JSON.parse(originalPortfolio.toString());
    const rows = JSON.parse(portfolio.data);
    const october = rows.at(-1);
    expect(october.month).toBe('2026-10');
    expect(october.total.assetsTenths).toBe(558524);
    october.total.assetsTenths += 10000; // EUR 1,000 million, in tenths of a million.
    portfolio.data = JSON.stringify(rows);
    await writeFile(portfolioPath, JSON.stringify(portfolio));
    const backupB = await build(app, join(root, 'B'), b);
    expect(backupB.edition).not.toBe(backupPreview.edition);
    await writeFile(portfolioPath, originalPortfolio);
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
    const promote = site.prepare(backupPreview);
    const stale = site.prepare(backupC);
    expect(site.state).toEqual(stateA);
    await verify(page, site, a, ['0,00 %', '0.00%']);
    // Preview only B's original document: all its subresources must already be on the bridge.
    cached = await readFile(join(backupPreview.root, 'en/fx/index.html'));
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
    const statePreview = { generation: 2, edition: backupPreview.edition, cutoff: days.at(-1) };
    expect(site.state).toEqual(statePreview);
    await page.reload();
    await expect(page.locator('dialog small')).toHaveText('SHA-256: ' + c.id);
    await expect(page.getByTestId('change')).toHaveText('+2.04%');
    cached = undefined;
    const previewVersion = site.read(versionPath)!.toString();
    expect(previewVersion).toContain(b.id);
    expect(previewVersion).not.toBe(versionA);
    await verify(page, site, b, ['+4,17 %', '+4.17%']);

    expect(() => site.prepare(backupPreview)).toThrow('El corte no avanza.');
    expect(() => site.prepare(backupC)).toThrow('El corte no avanza.');
    expect(site.state).toEqual(statePreview);
    const revise = site.prepare(backupB);
    expect(site.state).toEqual(statePreview);
    expect(site.read(versionPath)!.toString()).toBe(previewVersion);
    revise();
    const stateB = { ...statePreview, generation: 3, edition: backupB.edition };
    expect(site.state).toEqual(stateB);
    const versionB = site.read(versionPath)!.toString();
    expect(versionB).toContain(b.id);
    expect(versionB).not.toBe(previewVersion);
    await verify(page, site, b, ['+4,17 %', '+4.17%'], true);

    cached = htmlA;
    await page.goto('/es/fx/');
    await expect(page.getByTestId('change')).toHaveText('0,00 %');
    cached = undefined;

    const htmlB = site.read('/en/fx/index.html')!;
    // Damage outside FX must also stop a restore before any active document changes.
    const activePaths = [versionPath, ...['es', 'en'].flatMap(lang =>
      ['fx', 'capital', 'liquidity'].map(section => `/${lang}/${section}/index.html`))];
    const before = activePaths.map(path => site.read(path));
    const liquidity = join(backupA.root, 'en/liquidity/index.html');
    const original = await readFile(liquidity);
    await writeFile(liquidity, 'damaged liquidity copy');
    expect(() => site.restore(backupA)).toThrow(/^Copia no íntegra\.$/);
    expect(site.state).toEqual(stateB);
    expect(activePaths.map(path => site.read(path))).toEqual(before);
    await writeFile(liquidity, original);

    const restore = site.restore(backupA);
    expect(site.state).toEqual(stateB);
    restore();
    expect(site.state).toEqual({ ...stateA, generation: 4 });
    expect(site.read(versionPath)!.toString()).toBe(versionA);
    await verify(page, site, a, ['0,00 %', '0.00%']);
    cached = htmlB;
    await page.goto('/en/fx/');
    await expect(page.getByTestId('change')).toHaveText('+4.17%');
    expect(errors).toEqual([]);

    await writeFile(join(root, 'B/en/fx/index.html'), 'damaged copy');
    expect(() => site.prepare(backupB)).toThrow('Copia no íntegra');
    expect(site.state).toEqual({ ...stateA, generation: 4 });
    expect(site.read('/es/fx/index.html')!.equals(htmlA)).toBe(true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const baseDays = ['2026-12-16', '2026-12-17'];
const additions = ['2026-12-18', '2026-12-21', '2026-12-22'];
const cutoff = additions[2];

test('each imported financial snapshot contributes to the Kit version', async () => {
  test.slow(); // Build the baseline and then change each of the six inputs in isolation.
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-snapshots-'));
  try {
    const cwd = await workspace(root);
    await writeFile(join(cwd, 'src/lib/eurofxref-hist.zip'), syntheticZip(baseDays));
    const version = async () => {
      await promisify(execFile)('pnpm', ['build'], { cwd });
      return readFile(join(cwd, 'build/_app/version.json'), 'utf8');
    };
    const original = await version();
    for (const key of marketKeys) {
      const path = join(cwd, 'src/lib/markets', key + '.json');
      const bytes = await readFile(path);
      const block = JSON.parse(bytes.toString());
      block.accessed = '2027-01-04';
      await writeFile(path, JSON.stringify(block));
      expect.soft(await version(), key).not.toBe(original);
      await writeFile(path, bytes);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rebuilding the same inputs preserves every file but a daily update changes the Kit version', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-rebuild-'));
  try {
    const app = await workspace(root);
    const base = await reconcile(undefined, baseDays, async () => syntheticZip(baseDays));
    const first = await build(app, join(root, 'first'), base);
    const second = await build(app, join(root, 'second'), base);
    expect(second.checksum).toBe(first.checksum);

    const version = join(app, 'build/_app/version.json');
    const original = await readFile(version, 'utf8');
    await writeFile(join(app, 'src/routes/[lang=locale]/fx/+page.svelte'), '\n<p>Rebuilt</p>\n', { flag: 'a' });
    await promisify(execFile)('pnpm', ['build'], { cwd: app });
    const before = await readFile(version, 'utf8');
    expect(before).not.toBe(original);
    const daily = dailyZip(additions[0]);
    const pack = zipSync({ [`${additions[0]}-${await digest(daily)}.zip`]: daily });
    await writeFile(join(app, 'static/updates.zip'), pack);
    await promisify(execFile)('pnpm', ['build'], { cwd: app });
    expect(await readFile(version, 'utf8')).not.toBe(before);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

async function dailyWorkspace(app: string) {
  const base = await identifyHistory(syntheticZip(baseDays));
  const endpoints = { id: base.id, first: base.sessions[0], last: base.sessions.at(-1)! };
  await writeFile(join(app, 'src/lib/eurofxref-hist.zip'), base.bytes);
  await writeFile(join(app, '.mundiflux-base.json'), JSON.stringify(endpoints));
  return { base, endpoints };
}

test('daily site serves and checks both original downloads and pins comparisons to the combined edition', async ({ page, browser, baseURL }) => {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-daily-site-'));
  try {
    const app = await workspace(root);
    const { base } = await dailyWorkspace(app);
    const xml = recentXml([...baseDays, ...additions.slice(0, 2)]);
    const daily = dailyZip(cutoff, '0.8000');
    const xmlName = `${additions[1]}-${await digest(xml)}.xml`;
    const zipName = `${cutoff}-${await digest(daily)}.zip`;
    const pack = zipSync({ [xmlName]: xml, [zipName]: daily });
    const packId = await digest(pack);
    const edition = await editionId(base.id, packId);
    const joint = hash('sha256', edition + '\n' + hash('sha256', readMarketFiles(app)));
    expect(edition).not.toBe(base.id);
    const filename = 'updates-' + packId + '.zip';
    await writeFile(join(app, 'static/updates.zip'), pack);
    await promisify(execFile)('pnpm', ['build'], { cwd: app });
    const build = join(app, 'build');
    const assets = await readdir(build, { recursive: true });
    expect(assets.some(path => path.split('/').at(-1) === '.mundiflux-base.json')).toBe(false);
    expect(assets.filter(file => file.startsWith('updates') && file.endsWith('.zip'))).toEqual([filename]);
    expect(await readFile(join(build, filename))).toEqual(Buffer.from(pack));
    const headers = await readFile(join(build, '_headers'), 'utf8');
    const policy = headers.match(/^  Content-Security-Policy: (.+)$/m)![1];
    const cacheControl = headers.match(/^  Cache-Control: (.+)$/m)![1];
    expect(cacheControl).not.toContain('immutable');

    let replaced = false;
    let inconsistency: 'none' | 'altered pack' | 'missing pack' | 'edition' | 'cutoff' = 'none';
    async function serve(target: Page) {
      await target.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== baseURL) return route.abort();
        if (replaced && url.pathname.endsWith('.zip')) {
          // Edition B has replaced A. The unversioned path would serve B's bytes.
          const other = zipSync({ [xmlName]: xml });
          const available = url.pathname === '/updates.zip' || url.pathname === '/updates-' + await digest(other) + '.zip';
          return route.fulfill({ status: available ? 200 : 404, contentType: 'text/plain', body: available ? Buffer.from(other) : 'Gone' });
        }
        if (url.pathname === '/' + filename) {
          if (inconsistency === 'missing pack') return route.fulfill({ status: 404 });
          if (inconsistency === 'altered pack') {
            // The originals are still valid, but this is not the pack pinned by the HTML.
            const different = zipSync({ [xmlName]: xml, [zipName]: daily }, { level: 0 });
            return route.fulfill({ body: Buffer.from(different), contentType: 'application/zip' });
          }
        }
        const path = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
        if (!assets.includes(path.slice(1))) return route.fulfill({ status: 404 });
        const file = join(build, path.slice(1));
        if (route.request().isNavigationRequest() && (inconsistency === 'edition' || inconsistency === 'cutoff')) {
          const html = await readFile(file, 'utf8');
          const bootstrap = html.match(/<script>([\s\S]+?)<\/script>/)![1];
          const changed = inconsistency === 'edition'
            ? bootstrap.replace(edition, base.id) : bootstrap.replaceAll(cutoff, '2026-12-23');
          return route.fulfill({ body: html.replace(bootstrap, changed), contentType: 'text/html', headers: {
            'content-security-policy': policy.replace(hash('sha256', bootstrap, 'base64'), hash('sha256', changed, 'base64'))
          } });
        }
        const types: Record<string, string> = {
          js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml',
          woff2: 'font/woff2', zip: 'application/zip', json: 'application/json'
        };
        return route.fulfill({ path: file, contentType: types[path.split('.').at(-1)!],
          headers: { 'content-security-policy': policy, 'cache-control': cacheControl } });
      });
    }

    await serve(page);
    await page.addInitScript(() => {
      const fetch = window.fetch;
      const requests: Record<string, string | undefined> = {};
      Object.assign(window, { archiveRequests: requests });
      window.fetch = (input, options) => {
        if (typeof input === 'string' && input.endsWith('.zip')) requests[input] = options?.cache;
        return fetch(input, options);
      };
    });
    const noJS = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
    try {
      await serve(noJS);
      const selection = { from: 'CHF', to: 'EUR', base: 0, at: 1 } as const;
      const oldFragment = encode(selection, baseDays, base.id);
      const days = [...baseDays, ...additions];
      const combinedFragment = encode({ ...selection, at: days.length - 1 }, days, edition);
      const originals = unzipSync(await readFile(join(build, filename)));
      expect(originals).toEqual({ [xmlName]: xml, [zipName]: daily });
      for (const lang of ['es', 'en']) {
        const en = lang === 'en';
        const url = '/' + lang + '/fx/';
        await noJS.goto(url);
        await expect(noJS.locator('html')).toHaveAttribute('lang', lang);
        await expect(noJS.locator('meta[name="mundiflux-edition"]')).toHaveAttribute('content', joint);
        await expect(noJS.locator('.asof time')).toHaveAttribute('datetime', cutoff);
        await expect(noJS.locator('.snapshot > p')).toContainText(en ? '1.2500 EUR' : '1,2500 EUR');
        await expect(noJS.locator('.snapshot caption')).toHaveText(en
          ? 'Strength against MF11, from 16 Dec 2026 (base 100) to 22 Dec 2026'
          : 'Fortaleza frente a MF11, de 16 dic 2026 (base 100) a 22 dic 2026');
        await expect(noJS.locator('.snapshot tbody tr').first().locator('th')).toHaveText('JPY');
        await expect(noJS.locator('footer a[download]')).toHaveAttribute('download', 'eurofxref-hist.zip');
        await noJS.locator('.snapshot summary').click();

        await page.goto(url + combinedFragment);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.getByTestId('change')).toHaveText(en ? '+25.00%' : '+25,00 %');
        await expect(page.getByRole('slider')).toHaveAttribute('max', '4');
        await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', en ? '22 Dec 2026' : '22 dic 2026');
        const requests = await page.evaluate(() => (window as Window & { archiveRequests?: Record<string, string> }).archiveRequests!);
        expect(requests['/' + filename]).toBe('no-cache');
        expect(Object.entries(requests).find(([url]) => url.includes('eurofxref-hist'))?.[1]).toBe('force-cache');
        // The XML gives 1.10 USD per EUR; the last daily ZIP gives 1.20.
        const calculator = en ? 'Investment calculator' : 'Simulador de inversión';
        await expect(noJS.getByRole('button', { name: calculator })).toHaveCount(0);
        const launch = page.getByRole('button', { name: calculator, exact: true });
        await expect(launch).toBeVisible();
        await launch.click();
        const dialog = page.getByRole('dialog');
        const purchase = en ? 'Purchase date' : 'Fecha de compra';
        await dialog.getByRole('button', { name: purchase }).press('Enter');
        const picker = page.getByRole('dialog', { name: en ? 'Choose date' : 'Elegir fecha', exact: true });
        await picker.getByLabel(purchase).fill('2026-12-18');
        await picker.getByRole('button', { name: en ? 'Apply date' : 'Aplicar fecha' }).click();
        await dialog.getByLabel(en ? 'Initial investment in USD' : 'Inversión inicial en USD').fill('110');
        await dialog.getByLabel(en ? 'Current value in USD' : 'Valor actual en USD').fill('132.00');
        await dialog.getByRole('button', { name: en ? 'Calculate' : 'Calcular', exact: true }).click();
        const result = dialog.getByRole('region', { name: en ? 'Estimated proceeds' : 'Venta estimada' });
        await expect(result).toContainText(en ? '€110.00' : '110,00 €');
        await expect(result).toContainText(en ? '+€10.00' : '+10,00 €');
        await expect(result).toContainText(en ? '+10.00%' : '+10,00 %');
        await expect(result.locator('dt, dd')).toHaveText(en ? [
          'Purchase · 18 Dec 2026', '1 USD = 0.90909 EUR', 'Sale · 22 Dec 2026', '1 USD = 0.83333 EUR',
          'Initial cost', '€100.00', 'Current value at the initial rate', '€120.00',
          'Asset return at the initial rate', '+€20.00', 'Total currency effect', '−€10.00',
          'USD return needed to break even', '+9.09%'
        ] : [
          'Compra · 18 dic 2026', '1 USD = 0,90909 EUR', 'Venta · 22 dic 2026', '1 USD = 0,83333 EUR',
          'Coste inicial', '100,00 €', 'Valor actual al cambio inicial', '120,00 €',
          'Resultado del activo a cambio fijo', '+20,00 €', 'Efecto total de la divisa', '−10,00 €',
          'Rendimiento en USD para recuperar el coste', '+9,09 %'
        ]);
        // The verified XML and daily ZIP also supply 1.00 and 0.80 CHF per EUR.
        const reference = dialog.getByRole('combobox', { name: en ? 'Settlement currency' : 'Moneda de liquidación' });
        await reference.selectOption('CHF');
        await expect(result.locator('strong')).toHaveText(en ? 'CHF 88.00' : '88,00 CHF');
        await expect(result.locator('b')).toHaveText(en ? 'Total return: −CHF 12.00 (−12.00%)' : 'Resultado: −12,00 CHF (−12,00 %)');
        await expect(result.locator('dd')).toHaveText(en ? [
          '1 USD = 0.90909 CHF', '1 USD = 0.66667 CHF', 'CHF 100.00', 'CHF 120.00',
          '+CHF 20.00', '−CHF 32.00', '+36.36%'
        ] : [
          '1 USD = 0,90909 CHF', '1 USD = 0,66667 CHF', '100,00 CHF', '120,00 CHF',
          '+20,00 CHF', '−32,00 CHF', '+36,36 %'
        ]);
        await reference.selectOption('EUR');
        // 119.97 / 1.20 = 99.975 EUR. Round the proceeds and the loss independently.
        const value = dialog.getByLabel(en ? 'Current value in USD' : 'Valor actual en USD');
        await value.fill('119.97');
        await value.press('Enter');
        await expect(result.locator('strong')).toHaveText(en ? '€99.98' : '99,98 €');
        await expect(result.locator('b')).toHaveText(en ? 'Total return: −€0.03 (−0.03%)' : 'Resultado: −0,03 € (−0,03 %)');
        await page.keyboard.press('Escape');
        await expect(launch).toBeFocused();
        await page.getByRole('button', { name: en ? 'Methodology' : 'Metodología' }).click();
        for (const method of [noJS.locator('.snapshot details'), page.getByRole('dialog')]) {
          await expect(method.locator('small')).toHaveText('SHA-256: ' + edition);
          const historical = method.getByRole('link', { name: en
            ? 'Download original ECB historical base (ZIP)' : 'Descargar base histórica original del BCE (ZIP)' });
          await expect(historical).toBeVisible();
          const href = new URL((await historical.getAttribute('href'))!, baseURL);
          expect(href.origin).toBe(baseURL);
          expect(href.pathname).toMatch(/^\/_app\/immutable\/.*eurofxref-hist.*\.zip$/);
          expect(await readFile(join(build, href.pathname.slice(1)))).toEqual(Buffer.from(base.bytes));
          await expect(method).toContainText(base.id);
          await expect(method.locator(`time[datetime="${baseDays[1]}"]`)).toBeVisible();
          await expect(method.getByRole('link', { name: en
            ? 'Download original ECB updates (ZIP)' : 'Descargar novedades originales del BCE (ZIP)' }))
            .toHaveAttribute('href', '/' + filename);
          await expect(method).toContainText(packId);
          await expect(method.locator(`time[datetime="${additions[0]}"]`)).toBeVisible();
          await expect(method.locator(`time[datetime="${cutoff}"]`)).toBeVisible();
          await expect(method).toContainText(en ? 'unmodified ECB files' : 'archivos del BCE sin modificar');
        }
        expect(await noJS.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
        replaced = true;
        // Chromium downloads bypass page routing. Issue the GET at each retained link in a routed tab.
        const probe = await browser.newPage({ baseURL });
        await serve(probe);
        for (const target of [noJS, page]) {
          const link = await target.locator('a[download="updates.zip"]:visible').getAttribute('href');
          expect((await probe.goto(link!))?.status()).toBe(404);
        }
        await probe.close();
        replaced = false;
        await page.keyboard.press('Escape');
        await page.getByRole('link', { name: en ? 'Español' : 'English' }).click();
        await expect(page).toHaveURL('/' + (en ? 'es' : 'en') + '/fx/' + combinedFragment);
        await expect(page.getByRole('slider')).toBeVisible();

        await page.goto(url + oldFragment);
        await expect(page.getByRole('alert')).toHaveText(en
          ? 'The link does not match this edition, period or method.' : 'El enlace no corresponde a esta edición, período o método.');
        await page.goto(url + combinedFragment);
        for (const failure of ['altered pack', 'missing pack', 'edition', 'cutoff'] as const) {
          inconsistency = failure;
          await page.reload();
          await expect(page.getByRole('alert')).toHaveText(en
            ? 'The ECB archive could not be loaded or verified.' : 'No se pudo cargar o verificar el archivo del BCE.');
          await expect(page.getByRole('slider')).toHaveCount(0);
          await expect(page).toHaveURL(url + combinedFragment);
        }
        inconsistency = 'none';
      }
    } finally {
      await noJS.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('daily prerender rejects missing or invalid inputs instead of emitting a base-only edition', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mundiflux-daily-invalid-'));
  try {
    const cwd = await workspace(root);
    const { endpoints } = await dailyWorkspace(cwd);
    const run = () => promisify(execFile)('pnpm', ['build'], { cwd });
    await expect(run()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Expected updates.zip for the daily build.') });

    const daily = dailyZip(additions[0]);
    const pack = zipSync({ [`${additions[0]}-${await digest(daily)}.zip`]: daily });
    const updates = join(cwd, 'static', 'updates-' + await digest(pack) + '.zip');
    await mkdir(updates);
    await expect(run()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('EISDIR') });
    await rm(updates, { recursive: true });
    await writeFile(updates, zipSync({ [`${additions[0]}-${'0'.repeat(64)}.zip`]: daily }));
    await expect(run()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('No coincide la huella de las novedades.') });

    await writeFile(updates, pack);
    await writeFile(join(cwd, '.mundiflux-base.json'), JSON.stringify({ ...endpoints, id: '0'.repeat(64) }));
    await expect(run()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('The historical base does not match its SHA-256.') });
    const first = { ...endpoints.first, quotes: { ...endpoints.first.quotes, CHF: '0.5000' } };
    await writeFile(join(cwd, '.mundiflux-base.json'), JSON.stringify({ ...endpoints, first }));
    await expect(run()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('Invalid historical endpoints.') });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
