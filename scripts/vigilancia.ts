import { isTargetSession } from '../src/lib/target.ts';

const berlin = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const productionTime = '17:30:00';
const monitorTime = '20:15:00';
const api = 'https://api.github.com/repos/aivm23/MundiFlux/actions/workflows/produccion.yml/runs';
const sections = [['fx', 'MF11'], ['capital', 'TIC'], ['liquidity', 'CMT']] as const;
const languages = ['es', 'en'] as const;

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function expectedCutoff(date: Date) {
  for (;;) {
    const session = isTargetSession(date);
    const day = isoDay(date);
    if (session === undefined) throw Error(`Revisa el calendario TARGET para ${day.slice(0, 4)} antes de vigilar el cierre.`);
    if (session) return day;
    date.setUTCDate(date.getUTCDate() - 1);
  }
}

type Run = {
  event: string;
  head_branch: string;
  run_attempt: number;
  created_at: string;
  updated_at: string;
  status: string;
  conclusion: string | null;
};

async function checkProduction(day: string) {
  const inspect = 'Revisa produccion.yml en GitHub Actions (main).';
  const access = 'Revisa el acceso de lectura a produccion.yml.';
  const token = process.env.GH_TOKEN;
  if (!token) return 'GitHub Actions: falta el token automático de lectura. ' + access;

  // The Berlin afternoon is on the same UTC date in both winter and summer.
  const query = new URLSearchParams({ branch: 'main', event: 'schedule', created: day });
  let runs: Run[];
  try {
    const response = await fetch(api + '?' + query, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      redirect: 'error', signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) return `GitHub Actions: HTTP ${response.status}. ${access}`;
    const body = await response.json();
    if (!Array.isArray(body?.workflow_runs)) return 'GitHub Actions: lista de ejecuciones no válida. ' + access;
    runs = body.workflow_runs;
  } catch {
    return 'GitHub Actions: no se pudo consultar la lista de ejecuciones. ' + access;
  }

  const start = day + ' ' + productionTime;
  const deadline = day + ' ' + monitorTime;
  let found = false;
  for (const run of runs) {
    if (run?.event !== 'schedule' || run.head_branch !== 'main' || typeof run.created_at !== 'string') continue;
    const created = Date.parse(run.created_at);
    if (!Number.isFinite(created)) continue;
    const local = berlin.format(created);
    if (!local.startsWith(day + ' ') || local < start) continue;
    found = true;
    if (run.run_attempt !== 1 || run.status !== 'completed' || run.conclusion !== 'success'
      || typeof run.updated_at !== 'string') continue;
    const updated = Date.parse(run.updated_at);
    if (updated >= created && berlin.format(updated) < deadline) return;
  }
  const reason = found ? 'no se pudo confirmar el éxito del primer intento programado antes de las 20:15'
    : 'no consta una ejecución programada a partir de las 17:30';
  return `Producción (${day}, hora de Berlín): ${reason}. ${inspect}`;
}

type PageCheck = { problem: string } | { url: string; version: string };

async function checkPage(lang: 'es' | 'en', [section, dataset]: typeof sections[number], cutoff: string): Promise<PageCheck> {
  const url = `https://mundiflux.com/${lang}/${section}/`;
  let html: string;
  try {
    const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return { problem: `${url}: HTTP ${response.status}. Revisa la página publicada.` };
    html = await response.text();
  } catch {
    return { problem: `${url}: no se pudo consultar el sitio. Revisa la página publicada.` };
  }
  if (section === 'fx') {
    const asOf = html.match(/<div class="asof">([\s\S]*?)<\/div>/)?.[1];
    const observed = asOf?.match(/<time datetime="(\d{4}-\d{2}-\d{2})">/)?.[1];
    const parsed = new Date(observed ?? '');
    if (!observed || !Number.isFinite(+parsed) || isoDay(parsed) !== observed) {
      return { problem: `${url}: no se pudo leer la fecha de cierre en .asof. Revisa la página publicada.` };
    }
    if (observed < cutoff) {
      return { problem: `${url}: cierre ${observed}, se esperaba al menos ${cutoff}. Revisa la publicación en Pages.` };
    }
  }
  // app.html and hooks.server.ts set the prerendered document language; Site.svelte labels the footer button.
  const documentLanguage = html.match(/^\s*<!doctype html>\s*<html lang="(es|en)">/)?.[1];
  if (documentLanguage !== lang) {
    return { problem: `${url}: el idioma del documento debe ser «${lang}». Revisa la página publicada.` };
  }
  const footer = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1];
  const label = footer?.match(/<button\b[^>]*\saria-label="MundiFlux (v\d+\.\d+\.\d+(?:-beta\.\d+)?) · (MF11|TIC|CMT)"/);
  if (!label || label[2] !== dataset) {
    return { problem: `${url}: no se pudo leer la versión de MundiFlux en el pie de página (${dataset}). Revisa la página publicada.` };
  }
  return { url, version: label[1] };
}

export async function main(): Promise<0 | 1> {
  const [today, time] = berlin.format(new Date()).split(' ');
  const date = new Date(today);
  // Before tonight's deadline, including after midnight, check the last deadline that elapsed.
  if (time < monitorTime) date.setUTCDate(date.getUTCDate() - 1);
  const day = isoDay(date);
  let cutoff: string;
  try {
    cutoff = expectedCutoff(date);
  } catch (error) {
    console.error((error as Error).message);
    return 1;
  }
  const [production, ...pages] = await Promise.all([
    checkProduction(day), ...sections.flatMap(section => languages.map(lang => checkPage(lang, section, cutoff)))
  ]);
  const problems = production ? [production] : [];
  const published = pages.filter(page => 'version' in page);
  for (const page of pages) {
    if ('problem' in page) problems.push(page.problem);
  }
  if (new Set(published.map(page => page.version)).size > 1) {
    const details = published.map(({ url, version }) => `${url} (${version})`).join(', ');
    problems.push(`Las páginas publicadas no tienen la misma versión de MundiFlux: ${details}. Revisa la publicación en Pages.`);
  }
  for (const problem of problems) console.error(problem);
  if (problems.length) return 1;

  console.log(`Vigilancia de ${day}: producción programada correcta y cierre ${cutoff} vigente en ES y EN.`);
  return 0;
}

if (import.meta.main) process.exitCode = await main();
