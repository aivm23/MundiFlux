import { afterEach, expect, it, vi } from 'vitest';
import { main } from '../scripts/vigilancia.ts';

const api = 'https://api.github.com/repos/aivm23/MundiFlux/actions/workflows/produccion.yml/runs';
const site = 'https://mundiflux.com';
const day = '2027-07-12';
const token = 'token-simulado';

function run(start: string, end: string) {
  return {
    event: 'schedule', head_branch: 'main', run_attempt: 1, created_at: start, status: 'completed',
    conclusion: 'success', updated_at: end
  };
}

const scheduled = run(day + 'T15:30:00Z', day + 'T16:00:00Z');

// Static document language from app.html and the section footer from Site.svelte.
function page(lang: string, cutoff: string, dataset = 'MF11', version = 'v1.1.0') {
  const other = lang === 'es' ? 'en' : 'es';
  return `<!doctype html>
<html lang="${lang}"><head><title>MundiFlux</title></head><body><div>
    <header><a class="language" lang="${other}" hreflang="${other}">${other.toUpperCase()}</a></header>
    <main><div class="asof"><span><time datetime="${cutoff}">fecha local</time></span></div>
    <noscript><time datetime="${day}">fecha de metodología</time></noscript></main>
    <footer class="wrap"><button aria-label="MundiFlux ${version} · ${dataset}">
      <span>MundiFlux <span class="version">${version}</span> · ${dataset}</span>
    </button></footer>
  </div></body></html>`;
}

function simulate({
  now = day + 'T18:15:00Z',
  runs = Response.json({ workflow_runs: [scheduled] }),
  es = new Response(page('es', day)),
  en = new Response(page('en', day)),
  pages = {} as Record<string, Response>
} = {}) {
  vi.setSystemTime(new Date(now));
  vi.stubEnv('GH_TOKEN', token);
  const stdout = vi.spyOn(console, 'log').mockImplementation(() => {});
  const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
  const publicPages: Record<string, Response> = {
    '/es/fx/': es,
    '/en/fx/': en,
    '/es/capital/': new Response(page('es', '2027-05-31', 'TIC')),
    '/en/capital/': new Response(page('en', '2027-05-31', 'TIC')),
    '/es/liquidity/': new Response(page('es', '2027-07-08', 'CMT')),
    '/en/liquidity/': new Response(page('en', '2027-07-08', 'CMT')),
    ...pages
  };
  const fetch = vi.fn(async (input: string, init: RequestInit) => {
    if (input.startsWith(api + '?')) return runs;
    const response = input.startsWith(site + '/') && publicPages[input.slice(site.length)];
    if (!response) throw Error('URL no simulada: ' + input);
    if (response.status === 302 && init.redirect === 'error') throw new TypeError('fetch failed');
    return response;
  });
  vi.stubGlobal('fetch', fetch);
  return {
    fetch,
    async result() {
      const exitCode = await main();
      return { exitCode, stdout: stdout.mock.calls, stderr: stderr.mock.calls };
    }
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function success(forDay: string, cutoff = forDay) {
  return { exitCode: 0, stdout: [[`Vigilancia de ${forDay}: producción programada correcta y cierre ${cutoff} vigente en ES y EN.`]], stderr: [] };
}

function failure(...messages: string[]) {
  return { exitCode: 1, stdout: [], stderr: messages.map(message => [message]) };
}

function actionsMessage(reason: string) {
  return `Producción (${day}, hora de Berlín): ${reason}. Revisa produccion.yml en GitHub Actions (main).`;
}

it('checks only the canonical scheduled workflow and all six pages once without forwarding the token', async () => {
  const { fetch, result } = simulate();
  expect(await result()).toEqual(success(day));
  expect(fetch.mock.calls).toHaveLength(7);
  const [github] = fetch.mock.calls.filter(([url]) => url.startsWith(api));
  const githubUrl = new URL(github[0]);
  expect(githubUrl.origin + githubUrl.pathname).toBe(api);
  expect(Object.fromEntries(githubUrl.searchParams)).toEqual({
    branch: 'main', event: 'schedule', created: day
  });
  expect(github[1].redirect).toBe('error');
  expect(new Headers(github[1].headers).get('authorization')).toBe('Bearer ' + token);
  const publicCalls = fetch.mock.calls.filter(([url]) => !url.startsWith(api));
  expect(publicCalls.map(([url]) => url).sort()).toEqual([
    '/en/capital/', '/en/fx/', '/en/liquidity/', '/es/capital/', '/es/fx/', '/es/liquidity/'
  ].map(path => site + path));
  for (const [, init] of publicCalls) {
    expect(init.cache).toBe('no-store');
    expect(init.redirect).toBe('error');
    expect([...new Headers(init.headers)]).toEqual([]);
  }
});

it.each([
  ['verano', day, scheduled],
  ['invierno', '2027-01-18', run('2027-01-18T16:30:00Z', '2027-01-18T17:00:00Z')]
])('checks the last due Berlin day after midnight (%s)', async (_, forDay, production) => {
  const nextDay = new Date(forDay);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const cutoff = nextDay.toISOString().slice(0, 10);
  const { fetch, result } = simulate({
    now: forDay + 'T23:55:00Z', runs: Response.json({ workflow_runs: [production] }),
    es: new Response(page('es', cutoff)), en: new Response(page('en', forDay))
  });
  expect(await result()).toEqual(success(forDay));
  expect(fetch.mock.calls.find(([url]) => url.startsWith(api))?.[0]).toContain('created=' + forDay);
});

it.each([
  ['sábado', '2027-07-10', '2027-07-09', '15:30'],
  ['lunes de Pascua', '2027-03-29', '2027-03-25', '15:30'],
  ['Navidad', '2026-12-25', '2026-12-24', '16:30']
])('still checks the production schedule on %s, without expecting a new TARGET close', async (_, forDay, cutoff, utc) => {
  const { result } = simulate({
    now: forDay + 'T19:15:00Z',
    runs: Response.json({ workflow_runs: [run(forDay + 'T' + utc + ':00Z', forDay + 'T18:00:00Z')] }),
    es: new Response(page('es', cutoff)), en: new Response(page('en', cutoff))
  });
  expect(await result()).toEqual(success(forDay, cutoff));
});

it('does not let a manual, earlier, previous-day or non-main run replace the scheduled run', async () => {
  const { result } = simulate({ runs: Response.json({ workflow_runs: [
    { ...scheduled, event: 'workflow_dispatch' },
    { ...scheduled, head_branch: 'release' },
    { ...scheduled, created_at: day + 'T15:29:59Z' },
    { ...scheduled, created_at: '2027-07-11T23:00:00+02:00' }
  ] }) });
  expect(await result()).toEqual(failure(actionsMessage('no consta una ejecución programada a partir de las 17:30')));
});

it.each([
  ['fallida', { ...scheduled, conclusion: 'failure' }],
  ['reintentada manualmente', { ...scheduled, run_attempt: 2 }],
  ['en cola', { ...scheduled, status: 'queued', conclusion: null }],
  ['iniciada tarde', { ...scheduled, created_at: day + 'T18:15:01Z', updated_at: day + 'T18:48:00Z' }],
  ['terminada exactamente a las 20:15', { ...scheduled, updated_at: day + 'T18:15:00Z' }],
  ['terminada tarde', { ...scheduled, updated_at: day + 'T18:15:01Z' }],
  ['terminada al día siguiente', { ...scheduled, updated_at: day + 'T22:01:00Z' }]
])('rejects a production run that was %s even with fresh data', async (_, production) => {
  const { result } = simulate({ runs: Response.json({ workflow_runs: [production] }) });
  expect(await result()).toEqual(failure(actionsMessage('no se pudo confirmar el éxito del primer intento programado antes de las 20:15')));
});

it.each(['es', 'en'])('reports the stale as-of date in %s, not another time tag in the page', async lang => {
  const { result } = simulate({ [lang]: new Response(page(lang, '2027-07-09', 'MF11', 'v1.1.0-beta.3')) });
  expect(await result()).toEqual(failure(
    `${site}/${lang}/fx/: cierre 2027-07-09, se esperaba al menos ${day}. Revisa la publicación en Pages.`
  ));
});

it('reports an unavailable Actions API and both invalid page responses without exposing response bodies', async () => {
  const { result } = simulate({
    runs: new Response(token, { status: 403 }),
    es: new Response('<main><time datetime="' + day + '">otra fecha</time></main>'),
    en: new Response(token, { status: 503 })
  });
  expect(await result()).toEqual(failure(
    'GitHub Actions: HTTP 403. Revisa el acceso de lectura a produccion.yml.',
    site + '/es/fx/: no se pudo leer la fecha de cierre en .asof. Revisa la página publicada.',
    site + '/en/fx/: HTTP 503. Revisa la página publicada.'
  ));
});

it('reports a missing Capital page and a redirect from Liquidity without adding footer errors', async () => {
  const { result } = simulate({ pages: {
    '/es/capital/': new Response(token, { status: 404 }),
    '/en/liquidity/': new Response(null, { status: 302, headers: { Location: site + '/es/liquidity/' } })
  } });
  expect(await result()).toEqual(failure(
    site + '/es/capital/: HTTP 404. Revisa la página publicada.',
    site + '/en/liquidity/: no se pudo consultar el sitio. Revisa la página publicada.'
  ));
});

it('checks the document language rather than the language switch', async () => {
  const { result } = simulate({ pages: {
    '/en/capital/': new Response(page('es', '2027-05-31', 'TIC'))
  } });
  expect(await result()).toEqual(failure(
    site + '/en/capital/: el idioma del documento debe ser «en». Revisa la página publicada.'
  ));
});

it('requires a version label in the footer with the right dataset for the section', async () => {
  const { result } = simulate({ pages: {
    '/es/capital/': new Response(page('es', '2027-05-31', 'CMT')),
    '/es/liquidity/': new Response(page('es', '2027-07-08', 'CMT').replace(/<\/?footer\b[^>]*>/g, ''))
  } });
  expect(await result()).toEqual(failure(
    site + '/es/capital/: no se pudo leer la versión de MundiFlux en el pie de página (TIC). Revisa la página publicada.',
    site + '/es/liquidity/: no se pudo leer la versión de MundiFlux en el pie de página (CMT). Revisa la página publicada.'
  ));
});

it('rejects different software versions across successful public pages', async () => {
  const { result } = simulate({ pages: {
    '/en/liquidity/': new Response(page('en', '2027-07-08', 'CMT', 'v1.1.0-beta.3'))
  } });
  expect(await result()).toEqual(failure(
    'Las páginas publicadas no tienen la misma versión de MundiFlux: ' +
    `${site}/es/fx/ (v1.1.0), ${site}/en/fx/ (v1.1.0), ` +
    `${site}/es/capital/ (v1.1.0), ${site}/en/capital/ (v1.1.0), ` +
    `${site}/es/liquidity/ (v1.1.0), ${site}/en/liquidity/ (v1.1.0-beta.3). Revisa la publicación en Pages.`
  ));
});

it('fails closed without network requests when the TARGET calendar is unknown', async () => {
  const { fetch, result } = simulate({ now: '2028-01-03T19:15:00Z' });
  expect(await result()).toEqual(failure('Revisa el calendario TARGET para 2028 antes de vigilar el cierre.'));
  expect(fetch).not.toHaveBeenCalled();
});
