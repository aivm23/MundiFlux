import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { afterEach, expect, it } from 'vitest';
import { readMarketFiles, writeMarketFiles } from '../scripts/marketFiles.ts';
import { archiveSite, PilotSite } from '../scripts/pilot-site.ts';
import { identifyHistory } from '../src/lib/ecb.ts';
import { load } from '../src/routes/[lang=locale]/fx/+page.server.ts';
import { marketFixture } from './market-fixture.ts';
import { syntheticZip } from './pilot-fixture.ts';
import { dailyZip } from './updates-fixture.ts';

const roots: string[] = [];
const days = ['2026-12-16', '2026-12-17'];
const langPaths = ['/es/fx/index.html', '/en/fx/index.html'];
const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const expected = (fx: string, markets: Uint8Array) => sha(fx + '\n' + sha(markets));
const marker = (id: string) => `<meta name="mundiflux-edition" content="${id}">`;

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'mundiflux-site-edition-'));
  roots.push(root);
  return root;
}

function markets(root: string) {
  mkdirSync(join(root, 'src/lib'), { recursive: true });
  writeMarketFiles(root, Buffer.from(JSON.stringify(marketFixture())));
  return readMarketFiles(root);
}

function revisePortfolio(root: string) {
  const path = join(root, 'src/lib/markets/portfolio.json');
  const block = JSON.parse(readFileSync(path, 'utf8'));
  block.data = block.data.replace('"assetsTenths":-10', '"assetsTenths":-11');
  writeFileSync(path, JSON.stringify(block));
  return readMarketFiles(root);
}

it.each(['base', 'daily'] as const)('derives a joint %s identity without changing the FX identity or data', async mode => {
  const root = workspace();
  const original = markets(root);
  const base = syntheticZip(days);
  writeFileSync(join(root, 'src/lib/eurofxref-hist.zip'), base);
  mkdirSync(join(root, 'static'));
  const added = '2026-12-18';
  const daily = dailyZip(added);
  const pack = zipSync({ [`${added}-${sha(daily)}.zip`]: daily });
  if (mode === 'daily') writeFileSync(join(root, 'static/updates.zip'), pack);
  const fx = mode === 'daily' ? sha(sha(base) + '\n' + sha(pack)) : sha(base);
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const first = await load();
    expect(first).toMatchObject({ id: fx, base: { id: sha(base), end: days.at(-1) },
      updates: mode === 'daily' ? { id: sha(pack), start: added } : null,
      end: mode === 'daily' ? added : days.at(-1), edition: expected(fx, original) });
    const revised = revisePortfolio(root);
    expect(expected(fx, revised)).not.toBe(expected(fx, original));
    expect(await load()).toEqual({ ...first, edition: expected(fx, revised) });
  } finally {
    process.chdir(cwd);
  }
});

type FX = Awaited<ReturnType<typeof identifyHistory>>;
function build(fx: FX, bytes: Uint8Array) {
  const root = workspace();
  for (const path of langPaths) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), `<head>${marker(expected(fx.id, bytes))}</head><small>SHA-256: ${fx.id}</small>`);
  }
  writeFileSync(join(root, 'original.zip'), fx.bytes);
  return root;
}

it('accepts the self-closing edition marker emitted by the production prerender', async () => {
  const bytes = markets(workspace());
  const fx = await identifyHistory(syntheticZip(days));
  const output = build(fx, bytes);
  const edition = expected(fx.id, bytes);
  for (const path of langPaths) {
    const file = join(output, path);
    writeFileSync(file, readFileSync(file, 'utf8').replace(marker(edition), `<meta name="mundiflux-edition" content="${edition}"/>`));
  }
  expect(archiveSite(fx, output, workspace(), bytes)).toMatchObject({ fx: fx.id, edition, cutoff: days.at(-1) });
});

it.each(['es', 'en'].flatMap(lang => ['missing', 'stale', 'duplicate'].map(damage => [lang, damage])))
  ('rejects the %s page with a %s marker before copying the build', async (lang, damage) => {
    const root = workspace();
    const bytes = markets(root);
    const fx = await identifyHistory(syntheticZip(days));
    const output = build(fx, bytes);
    const path = join(output, lang, 'fx/index.html');
    const correct = marker(expected(fx.id, bytes));
    const wrong = marker(expected(fx.id, revisePortfolio(root)));
    writeFileSync(path, readFileSync(path, 'utf8').replace(correct,
      damage === 'missing' ? '' : damage === 'stale' ? wrong : correct + wrong));
    const archive = join(root, 'archive');
    expect(() => archiveSite(fx, output, archive, bytes)).toThrow(`El HTML de ${lang} no corresponde al corte.`);
    expect(existsSync(archive)).toBe(false);
  });

it.each(langPaths.flatMap(path => [false, true].map(real => ({ path, real }))))(
  'ignores a commented marker in $path (real marker: $real)', async ({ path, real }) => {
    const root = workspace();
    const bytes = markets(root);
    const fx = await identifyHistory(syntheticZip(days));
    const output = build(fx, bytes);
    const file = join(output, path);
    const tag = marker(expected(fx.id, bytes));
    writeFileSync(file, readFileSync(file, 'utf8').replace(tag, `${real ? tag : ''}<!--${tag}-->`));
    const archive = join(root, 'archive');
    if (real) {
      expect(archiveSite(fx, output, archive, bytes).edition).toBe(expected(fx.id, bytes));
    } else {
      expect(() => archiveSite(fx, output, archive, bytes)).toThrow(`El HTML de ${path.slice(1, 3)} no corresponde al corte.`);
      expect(existsSync(archive)).toBe(false);
    }
  });

it('still rejects a replaced FX original even with the expected edition markers', async () => {
  const root = workspace();
  const bytes = markets(root);
  const fx = await identifyHistory(syntheticZip(days));
  const output = build(fx, bytes);
  writeFileSync(join(output, 'original.zip'), syntheticZip(days, '0.9900'));
  const archive = join(root, 'archive');
  expect(() => archiveSite(fx, output, archive, bytes)).toThrow('El ZIP de la compilación no corresponde al corte.');
  expect(existsSync(archive)).toBe(false);
});

it('activates a revision at the same FX cutoff, rejects stale generation, and restores the checked copy', async () => {
  const root = workspace();
  const bytes = markets(root);
  const revised = revisePortfolio(root);
  const fx = await identifyHistory(syntheticZip(days));
  const initial = archiveSite(fx, build(fx, bytes), join(root, 'initial'), bytes);
  const candidate = archiveSite(fx, build(fx, revised), join(root, 'candidate'), revised);
  const site = new PilotSite();
  site.prepare(initial)();
  const first = site.state;
  const original = langPaths.map(path => site.read(path));
  const promote = site.prepare(candidate);
  const obsolete = site.prepare(candidate);
  expect(site.state).toEqual(first);
  expect(langPaths.map(path => site.read(path))).toEqual(original);
  promote();
  const active = { generation: 2, edition: expected(fx.id, revised), cutoff: days.at(-1) };
  expect(site.state).toEqual(active);
  for (const path of langPaths) expect(site.read(path)?.toString()).toContain(marker(active.edition));
  expect(obsolete).toThrow('Generación obsoleta.');
  expect(site.state).toEqual(active);
  site.restore(initial)();
  expect(site.state).toEqual({ generation: 3, edition: expected(fx.id, bytes), cutoff: days.at(-1) });
  expect(langPaths.map(path => site.read(path))).toEqual(original);
});

it('leaves the active state and pages unchanged for an older cutoff, different FX at the same cutoff, or an unchanged edition', async () => {
  const root = workspace();
  const bytes = markets(root);
  const revised = revisePortfolio(root);
  const fx = await identifyHistory(syntheticZip(days));
  const earlier = await identifyHistory(syntheticZip(['2026-12-15', days[0]]));
  const other = await identifyHistory(syntheticZip(days, '0.9900'));
  const archive = (edition: FX, projections: Uint8Array, name: string) =>
    archiveSite(edition, build(edition, projections), join(root, name), projections);
  const current = archive(fx, bytes, 'current');
  const rebuilt = build(fx, bytes);
  writeFileSync(join(rebuilt, 'index.html'), '<p>Different build</p>');
  const sameEdition = archiveSite(fx, rebuilt, join(root, 'same-edition'), bytes);
  expect(sameEdition.checksum).not.toBe(current.checksum);
  const site = new PilotSite();
  site.prepare(current)();
  const state = site.state;
  const pages = langPaths.map(path => site.read(path));
  for (const rejected of [archive(earlier, revised, 'earlier'), archive(other, revised, 'other'), sameEdition]) {
    expect(() => site.prepare(rejected)).toThrow('El corte no avanza.');
    expect(site.state).toEqual(state);
    expect(langPaths.map(path => site.read(path))).toEqual(pages);
  }
});
