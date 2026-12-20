<script lang="ts">
  import '@fontsource-variable/manrope/index.css';
  import { version } from '../../../../package.json';
  import './site.css';
  import { onMount } from 'svelte';
  import type { PageProps } from './$types';
  import { digest, source, readHistory, type Session } from '../../../lib/ecb.ts';
  import { editionId, readUpdates } from '../../../lib/updates.ts';
  import { afterNavigate, goto } from '$app/navigation';
  import { ui } from '../../../lib/i18n.ts';
  import { dismissOnBackdrop } from './dismissOnBackdrop.ts';
  import { decode, encode, type Pair, type Selection } from '../../../lib/view.ts';
  import original from '../../../lib/eurofxref-hist.zip?url';
  import Icon from '../../../lib/Icon.svelte';
  import Explorer from './Explorer.svelte';
  import Questions from './Questions.svelte';
  import Investment from './Investment.svelte';
  import Reserves from './Reserves.svelte';
  import ReadingDialog from './ReadingDialog.svelte';

  let effectiveOpen = $state(false);
  let pricesOpen = $state(false);
  let investment = $state.raw<Pair>();
  let { data }: PageProps = $props();
  const { lang, t, date, index, price } = $derived(ui());
  const other = $derived(lang === 'es' ? 'en' : 'es');
  const languageName = $derived(other === 'en' ? 'English' : 'Español');
  const updatesUrl = $derived('/updates-' + data.updates?.id + '.zip');
  let fragment = $state<string>();
  let verified = $state.raw<{ id: string; sessions: Session[] }>();
  const sessions = $derived(verified?.sessions ?? []);
  const days = $derived(sessions.map(s => s.date));
  let unavailable = $state(false);
  const failed = $derived(unavailable || !!verified && (verified.id !== data.id || days.at(-1) !== data.end));
  const ready = $derived(!!verified && !failed);
  const selected = $derived(fragment !== undefined && ready ? decode(fragment, days, data.id) : null);
  let dark = $state(false);
  let copied = $state(false);
  let manualLink = $state('');
  let method: HTMLDialogElement;

  function invest() {
    investment = { from: 'USD', to: 'EUR' };
  }

  function showQuestions() {
    const heading = document.getElementById('questions');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView();
  }

  function restore() {
    fragment = location.hash;
    copied = false;
    manualLink = '';
  }

  async function choose(next?: Selection) {
    // Record hash changes in the router's history so Back also restores the language.
    const url = new URL(location.href);
    url.hash = next ? encode(next, days, data.id) : '';
    if (url.href !== location.href) await goto(url, { shallow: true });
    restore();
  }

  afterNavigate(restore);
  $effect(() => { document.documentElement.lang = lang; });

  async function download(url: string, cache: RequestCache) {
    const response = await fetch(url, { cache });
    if (!response.ok) throw new Error('Download unavailable.');
    return new Uint8Array(await response.arrayBuffer());
  }

  onMount(() => {
    dark = matchMedia('(prefers-color-scheme: dark)').matches;
    async function open() {
      const { base, updates, id, end } = data;
      try {
        const [bytes, pack] = await Promise.all([
          download(original, import.meta.env.PROD ? 'force-cache' : 'default'),
          updates ? download(updatesUrl, 'no-cache') : undefined
        ]);
        const history = await readHistory(bytes, base.id);
        const updatesHash = pack && await digest(pack);
        if (updatesHash !== updates?.id || await editionId(base.id, updatesHash) !== id) {
          throw new Error('The edition does not match its SHA-256.');
        }
        if (pack) history.push(...await readUpdates(pack, history.at(-1)!));
        if (history.at(-1)?.date !== end) throw new Error('The edition does not match its cutoff.');
        verified = { id, sessions: history };
        restore();
      } catch {
        unavailable = true;
      }
    }
    void open();
  });

  async function share() {
    if (!selected) return;
    const link = new URL(encode(selected, days, data.id), location.href).href;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      manualLink = link;
    }
  }
</script>

{#snippet methodology()}
  {#each t.methodText as paragraph}<p>{paragraph}</p>{/each}
  <p>MF-FX 1.0 · {date(data.start)} – {date(data.end)}.</p>
  <p>
    <a href={original} download="eurofxref-hist.zip">{t.baseDownload}</a><br />
    <time datetime={data.start}>{date(data.start)}</time> – <time datetime={data.base.end}>{date(data.base.end)}</time><br />
    <span class="archive-hash">SHA-256: {data.base.id}</span>
  </p>
  {#if data.updates}
    <p>
      <a href={updatesUrl} rel="external" download="updates.zip">{t.updatesDownload}</a><br />
      <time datetime={data.updates.start}>{date(data.updates.start)}</time> – <time datetime={data.end}>{date(data.end)}</time><br />
      <span class="archive-hash">SHA-256: {data.updates.id}</span><br />
      {t.updatesOriginals}
    </p>
  {/if}
  <small>SHA-256: {data.id}</small>
{/snippet}

<svelte:window onhashchange={restore} />
<svelte:head>
  <title>{t.heading} | MundiFlux</title>
  <link rel="canonical" href="/{lang}/fx/" />
  <link rel="alternate" hreflang="es" href="/es/fx/" />
  <link rel="alternate" hreflang="en" href="/en/fx/" />
  <link rel="icon" type="image/svg+xml" href="/mundiflux.svg" />
  <meta name="description" content={t.description} />
</svelte:head>

<div class="app" class:dark>
  <header>
    <div class="wrap topbar">
      <a class="brand" href="/{lang}/fx/" aria-label={t.home}>
        <img src="/mundiflux.svg" width="48" height="42" alt="MundiFlux" />
        <span aria-hidden="true">MundiFlux</span>
      </a>
      <nav aria-label={t.navigation}>
        <a href="/{lang}/fx/" aria-current="page">{t.currencies}</a>
        <button onclick={() => method.showModal()} aria-label={t.method}><Icon name="book" /><span>{t.method}</span></button>
      </nav>
      <div class="actions">
        <a class="language" lang={other} hreflang={other} aria-disabled={fragment === undefined}
          href={fragment === undefined ? undefined : `/${other}/fx/${fragment}`}
          aria-label={languageName}>{other.toUpperCase()}</a>
        <noscript>
          <a class="language" lang={other} hreflang={other} href="/{other}/fx/"
            aria-label={languageName}>{other.toUpperCase()}</a>
        </noscript>
        <button class="theme" onclick={() => dark = !dark} aria-pressed={dark} aria-label={t.theme}><Icon name={dark ? 'sun' : 'moon'} size={20} /></button>
        <button class="solid" disabled={!selected} onclick={share} aria-label={t.share} title={t.copy}>
          <Icon name={copied ? 'check' : 'share'} size={17} /><span>{copied ? t.copied : t.share}</span>
        </button>
      </div>
    </div>
  </header>
  <main class="wrap">
    <div class="heading">
      <h1>{t.heading}</h1>
      <div class="references">
        <div class="asof">
          <span>{t.asOf} <time datetime={data.end}>{date(data.end)}</time></span>
        </div>
        {#if fragment !== undefined}
          <div class="monthly">
            <button class="jump" aria-haspopup="dialog" onclick={() => effectiveOpen = true}>
              <Icon name="table" size={16} />{t.effective.open}
            </button>
            {#if failed}
              <button class="jump" aria-haspopup="dialog" onclick={() => pricesOpen = true}>
                <Icon name="book" size={16} />{t.prices.open}
              </button>
            {/if}
          </div>
        {/if}
        {#if ready}
          <button class="jump" onclick={showQuestions}>
            {t.questions} <Icon name="down" size={15} />
          </button>
          <button class="jump launch" aria-haspopup="dialog" onclick={invest}>
            <Icon name="chart" />{t.calculator}
          </button>
        {/if}
      </div>
    </div>
    {#if copied}<span class="sr" role="status">{t.confirmation}</span>{/if}
    {#if manualLink}<label>{t.manual} <input readonly value={manualLink} onfocus={e => e.currentTarget.select()} /></label>{/if}
    {#if selected}
      <Explorer {sessions} {days} {selected} {choose} explain={() => method.showModal()} />
    {:else if failed || sessions.length}
      <div class="notice">
        <p role="alert">{failed ? t.failed : t.invalid}</p>
        {#if failed}<button class="solid" onclick={() => location.reload()}>{t.retry}</button>
        {:else}<button class="solid" onclick={() => choose(decode('', days, data.id)!)}>{t.current}</button>{/if}
      </div>
    {:else}
      <div class="snapshot">
        <p>{t.snapshot(price(data.rate), date(data.end))}</p>
        <noscript>
          {t.enable}
          <details>
            <summary>{t.methodTitle}</summary>
            {@render methodology()}
          </details>
        </noscript>
        <table>
          <caption>{t.snapshotTitle(date(data.start), date(data.end))}</caption>
          <thead><tr><th>{t.currency}</th><th>{t.index}</th><th>{t.ahead}</th></tr></thead>
          <tbody>
            {#each data.rows as row}
              <tr><th scope="row">{row.code}</th><td>{index(row.level)}</td><td>{row.wins} {t.outOf}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
    {#if ready}
      <Questions {days} {sessions} {invest} prices={() => pricesOpen = true} />
      {#key investment}
        {#if investment}
          <Investment {sessions} {days} pair={investment} onclose={() => investment = undefined} />
        {/if}
      {/key}
    {/if}
    <p class="help">{t.source}: <a href={source}>{t.bank} <Icon name="link" size={14} /></a>. {t.credit}</p>
    {#if !ready}
      <section aria-labelledby="reserves-title">
        <h2 id="reserves-title">{t.reserves.title}</h2>
        <Reserves />
      </section>
    {/if}
  </main>
  <footer class="wrap">
    <button onclick={() => method.showModal()}>MundiFlux v{version} · MF11 <Icon name="info" size={15} /></button>
    <noscript><a href={original} download="eurofxref-hist.zip">MundiFlux v{version} · {t.download}</a></noscript>
    <details>
      <summary>{t.about}</summary>
      <p>{t.publisher} <a href="https://github.com/aivm23">aivm23</a>. {t.fixed}</p>
      <p>{t.dataCredit}</p>
      <p>{t.privacy}</p>
      <p>{t.hosting} <a href="https://www.cloudflare.com/privacypolicy/">{t.policy}</a></p>
      <p><a href="/licencia.txt" rel="external">MIT · MundiFlux</a> · <a href="/avisos-terceros.txt">{t.licenses}</a></p>
    </details>
    <a class="designer" href="https://aivm23.com/">
      {t.designedBy}
      <img src={dark ? '/aivm23-logo.svg' : '/aivm23-logo-fondo-claro.svg'} alt="aivm23" width="110" height="22" />
    </a>
  </footer>
  {#if pricesOpen}
    <ReadingDialog title={t.prices.title} onclose={() => pricesOpen = false}>
      {#await import('./BilateralPrices.svelte')}
        <p role="status">{t.prices.loading}</p>
      {:then { default: BilateralPrices }}
        <BilateralPrices />
      {:catch}
        <p role="alert">{t.prices.unavailable}</p>
      {/await}
    </ReadingDialog>
  {/if}
  {#if effectiveOpen}
    <ReadingDialog title={t.effective.title} onclose={() => effectiveOpen = false}>
      {#await import('./EffectiveRates.svelte')}
        <p role="status">{t.effective.loading}</p>
      {:then { default: EffectiveRates }}
        <EffectiveRates />
      {:catch}
        <p role="alert">{t.effective.unavailable}</p>
      {/await}
    </ReadingDialog>
  {/if}
  <dialog {@attach dismissOnBackdrop} bind:this={method} aria-labelledby="method-title">
    <div class="between">
      <h2 id="method-title">{t.methodTitle}</h2>
      <button aria-label={t.close} onclick={() => method.close()}><Icon name="close"/></button>
    </div>
    {@render methodology()}
  </dialog>
</div>
