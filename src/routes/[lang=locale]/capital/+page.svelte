<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageProps } from './$types';
  import { ui } from '../../../lib/i18n.ts';
  import { instruments, type Instrument } from '../../../lib/tic.ts';
  import Icon from '../../../lib/Icon.svelte';
  import Site from '../Site.svelte';
  import Consultation from '../Consultation.svelte';
  import QuestionsLink from '../QuestionsLink.svelte';
  import SourceDetails from '../SourceDetails.svelte';
  import ValueSelect from '../ValueSelect.svelte';
  import { dismissOnBackdrop } from '../fx/dismissOnBackdrop.ts';
  import CapitalPlot from './CapitalPlot.svelte';
  import TradeComparison from './TradeComparison.svelte';

  let { data }: PageProps = $props();
  const { t, month, locale, lang } = $derived(ui());
  const copy = $derived(t.capital);
  const english = $derived(locale === 'en-GB');
  const counterpartyLabel = $derived(english ? 'TIC counterparty' : 'Contraparte TIC');
  const aggregateLabel = $derived(english ? 'Foreign aggregate' : 'Total exterior');
  const countryNames = $derived(new Intl.DisplayNames(locale, { type: 'region' }));
  const counterpartyName = (code: string) => code ? countryNames.of(code) ?? code : aggregateLabel;
  const amount = $derived(new Intl.NumberFormat(locale));
  const signed = $derived(new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }));
  const net = (value: number) => signed.format(value).replace('-', '−');
  const source = 'https://home.treasury.gov/data/treasury-international-capital-tic-system-home-page/tic-forms-instructions/securities-a-us-transactions-with-foreign-residents-in-long-term-securities';
  let method: HTMLDialogElement;
  let ready = $state(false);
  let instrument = $state<Instrument | 'total'>('total');
  let country = $state('');
  let table = $state(false);
  let history = $state<HTMLDivElement>();
  let windowSize = $state(0);
  let selected = $state<number>();
  let preview = $state<number>();
  const selectedSeries = $derived(data.counterparties.find(item => item.country === country)?.series ?? data.series);
  const series = $derived(windowSize ? selectedSeries.slice(-windowSize) : selectedSeries);
  const last = $derived(series.length - 1);
  const at = $derived(preview ?? selected ?? last);
  const current = $derived(series[at]);
  const trades = $derived(current[instrument]);
  const points = $derived(series.map(row => ({ month: row.month, ...row[instrument] })));
  const peak = $derived(Math.max(1, ...instruments.map(k => Math.abs(current[k].net)), Math.abs(current.total.net)));
  const categories = ['total', ...instruments] as const;
  onMount(() => { ready = true; });

  // A closed base-select opens on arrows instead of stepping through the countries.
  function stepCountry(event: KeyboardEvent & { currentTarget: HTMLSelectElement }) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const select = event.currentTarget;
    if (!CSS.supports('appearance: base-select') || select.matches(':open')) return;
    event.preventDefault();
    const next = select.selectedIndex + (event.key === 'ArrowDown' ? 1 : -1);
    if (select.options[next]) country = select.options[next].value;
  }

  // Keep the chosen month below the sticky header without moving the page.
  $effect(() => {
    if (!table || !history) return;
    const row = history.querySelectorAll('tbody tr')[at] as HTMLTableRowElement;
    const top = row.offsetTop - history.querySelector('thead')!.offsetHeight;
    const bottom = row.offsetTop + row.offsetHeight - history.clientHeight;
    history.scrollTop = Math.max(bottom, Math.min(top, history.scrollTop));
  });

  function choose(i?: number) {
    preview = undefined;
    selected = i;
  }
</script>

{#snippet methodology()}
  <p>{copy.description} {copy.units}.</p>
  <p>{copy.calculation}</p>
  <p>{copy.scope}</p>
  {#if data.counterparties.length}<p>{copy.counterpartyScope}</p>{/if}
  <p>{copy.break}</p>
  <p>{data.sample ? copy.example : copy.credit}</p>
{/snippet}

<Site section="capital" fragment="" method={() => method.showModal()}>
  {#snippet credits()}
    <p>{t.publisher} <a href="https://github.com/aivm23">aivm23</a>.</p>
    <p>{copy.local}</p>
  {/snippet}
  <main class="wrap">
    <div class="heading">
      <h1>{copy.heading}</h1>
      <div class="references">
        <div class="asof">
          {#if data.sample}
            <strong>{copy.sample}</strong>
          {:else}
            {copy.asOf} <time datetime={data.series.at(-1)!.month}>{month(data.series.at(-1)!.month)}</time>
          {/if}
        </div>
        {#if ready}
          <QuestionsLink />
        {/if}
      </div>
    </div>
    <div class="board">
      <section class="studio" aria-label={copy.headingNet}>
        <div class="pair">
          <h2>{copy.headingNet}</h2>
          <div class="quote">
            <strong>{month(current.month)}</strong>
            <b class="change" class:loss={trades.net < 0}>{net(trades.net)}</b>
          </div>
        </div>
        {#if ready}
          <div class="tools">
            {#if data.counterparties.length}
              <label class="counterparty">
                {counterpartyLabel}
                <ValueSelect label={counterpartyLabel} bind:value={country} onkeydown={stepCountry}
                  describedBy={country || data.unavailableCounterparties ? 'tic-scope' : undefined}
                  options={['', ...data.counterparties.map(item => item.country)]}
                  format={counterpartyName} />
              </label>
            {/if}
            <div class="periods" role="group" aria-label={copy.period}>
              {#each [6, 12, 0] as size}
                {#if size < selectedSeries.length}
                  <button aria-pressed={windowSize === size} onclick={() => { windowSize = size; choose(); }}>
                    {t.preset(size === 6 ? '6M' : size === 12 ? '1A' : 'Máx.')}
                  </button>
                {/if}
              {/each}
            </div>
            <div class="modes" role="group" aria-label={t.display}>
              <button aria-label={t.chart} title={t.chart} aria-pressed={!table} onclick={() => table = false}><Icon name="chart" /></button>
              <button aria-label={t.table} title={t.table} aria-pressed={table} onclick={() => table = true}><Icon name="table" /></button>
            </div>
          </div>
        {/if}
        {#if country || data.unavailableCounterparties}
          <div id="tic-scope">
            {#if country}<p class="help">{copy.counterpartyScope}</p>{/if}
            {#if data.unavailableCounterparties}
              <p class="help">{english
                ? 'Counterparties with missing months or discrepancies between the figures are not shown.'
                : 'No se muestran las contrapartes con meses incompletos o discrepancias en las cifras.'}</p>
            {/if}
          </div>
        {/if}
        <div class="between caption"><strong>{copy.names[instrument]}</strong><span>{copy.units}</span></div>
        {#if table || !ready}
          <div class="history" bind:this={history}>
            <table>
              <caption class="sr">{copy.names[instrument]} · {copy.units}</caption>
              <thead><tr><th>{t.month}</th><th>{copy.purchases}</th><th>{copy.sales}</th><th>{copy.net}</th></tr></thead>
              <tbody>
                {#each points as point, i}
                  <tr class:marked={i === at}>
                    <th scope="row">
                      {#if ready}<button onclick={() => choose(i)} aria-pressed={i === at}>{month(point.month)}</button>
                      {:else}{month(point.month)}{/if}
                    </th>
                    <td>{amount.format(point.purchases)}</td><td>{amount.format(point.sales)}</td>
                    <td class:gain={point.net > 0} class:loss={point.net < 0}>{net(point.net)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <CapitalPlot {points} {at} {choose} inspect={i => preview = i} />
        {/if}
        {#if ready}
          <div class="ruler">
            <div class="date"><Icon name="calendar" size={16} />{month(series[0].month)}</div>
            <div class="slider">
              <input type="range" min="0" max={last} value={at} aria-label={t.month} aria-valuetext={`${month(current.month)}: ${net(trades.net)} · ${copy.units}`}
                oninput={e => choose(e.currentTarget.valueAsNumber)} />
            </div>
            <div class="steppers">
              <button disabled={!at} aria-label={t.previousMonth} onclick={() => choose(at - 1)}><Icon name="previous" /></button>
              <strong>{month(current.month)}</strong>
              <button disabled={at === last} aria-label={t.nextMonth} onclick={() => choose(at + 1)}><Icon name="next" /></button>
            </div>
          </div>
        {/if}
        <p class="reading">{copy.meaning}</p>
        {#if ready}
          <TradeComparison {series} {current} {instrument} counterparty={counterpartyName(country)}
            amount={amount.format} signed={net} />
        {/if}
      </section>
      <aside>
        <div class="between"><h2>{copy.instruments}</h2><time datetime={current.month}>{month(current.month)}</time></div>
        <div class="between caption"><span>{copy.units}</span><strong>{copy.net}</strong></div>
        {#each categories as key}
          {@const value = current[key].net}
          <div class="instrument" class:marked={instrument === key}>
            {#if ready}
              <button aria-pressed={instrument === key} onclick={() => instrument = key}>{copy.names[key]}</button>
            {:else}<strong>{copy.names[key]}</strong>{/if}
            <svg width="68" height="24" viewBox="0 0 68 24" aria-hidden="true">
              <path d="M34 2v20" stroke="var(--axis)" />
              <rect x={34 + 33 * Math.min(0, value) / peak} y="7" width={33 * Math.abs(value) / peak}
                height="10" rx="2" fill={value < 0 ? 'var(--fall)' : 'var(--jade)'} />
            </svg>
            <b class:gain={value > 0} class:loss={value < 0}>{net(value)}</b>
          </div>
        {/each}
        <dl>
          <div><dt>{copy.purchases}</dt><dd>{amount.format(trades.purchases)}</dd></div>
          <div><dt>{copy.sales}</dt><dd>{amount.format(trades.sales)}</dd></div>
        </dl>
        <p class="help">{copy.names[instrument]} · {copy.units}</p>
      </aside>
    </div>
    {#if ready}
      <Consultation questions={[
        {
          icon: 'chart',
          title: lang === 'es' ? 'Cartera de la eurozona' : 'Euro area portfolio flows',
          question: lang === 'es'
            ? '¿Cuánta inversión de cartera entra y sale de la eurozona?'
            : 'How much portfolio investment flows into and out of the euro area?',
          context: lang === 'es' ? 'BCE vía Eurostat · Datos mensuales' : 'ECB via Eurostat · Monthly data',
          load: () => import('./EuroPortfolio.svelte')
        },
        {
          icon: 'swap',
          title: lang === 'es' ? 'Futuros de divisas' : 'Currency futures',
          question: lang === 'es'
            ? '¿Qué grupos tienen más posiciones largas que cortas?'
            : 'Which groups hold more long positions than short positions?',
          context: lang === 'es' ? 'CFTC · Posiciones netas en futuros' : 'CFTC · Net futures positions',
          load: () => import('./CurrencyFutures.svelte')
        },
        {
          icon: 'calendar',
          title: lang === 'es' ? 'Septiembre de 2026' : 'September 2026',
          question: lang === 'es'
            ? '¿Cómo variaron el euro, los flujos de cartera y los tipos?'
            : 'How did the euro, portfolio flows and interest rates change?',
          context: lang === 'es' ? 'Divisas, Capital y Liquidez' : 'Currencies, Capital and Liquidity',
          load: () => import('./SeptemberEpisode.svelte')
        }
      ]} />
    {/if}
    <p class="help">
      {data.sample ? copy.concept : t.source}: <a href={source}>{copy.source} <Icon name="link" size={14} /></a>.
      {data.sample ? copy.example : copy.credit}
    </p>
    <SourceDetails>
      {#if data.sample}
        <p>{copy.exampleScope}</p>
        <p>{copy.exampleDates}</p>
      {:else}
        {@const first = data.series[0].month}
        {@const latest = data.series.at(-1)!.month}
        <p><time datetime={first}>{month(first)}</time> – <time datetime={latest}>{month(latest)}</time> ·
          {copy.coverage(data.series.length)}. {copy.scope}</p>
        <p>{t.sourceDetails.noDates}</p>
      {/if}
      <p>{copy.reuse}</p>
    </SourceDetails>
    <noscript><details><summary>{copy.methodTitle}</summary>{@render methodology()}</details></noscript>
  </main>
  <dialog {@attach dismissOnBackdrop} bind:this={method} aria-labelledby="tic-method">
    <div class="between">
      <h2 id="tic-method">{copy.methodTitle}</h2>
      <button aria-label={t.close} onclick={() => method.close()}><Icon name="close" /></button>
    </div>
    {@render methodology()}
  </dialog>
</Site>

<style>
  h1 { text-wrap: balance; }
  .history { position: relative; }
  .caption, aside time, dt { color: var(--muted); font-size: .84rem; font-weight: 650; }
  .caption { flex-wrap: wrap; gap: 4px; margin-top: 12px; }
  .caption strong { color: var(--ink); font-size: .95rem; }
  .asof strong { color: var(--violet); }
  .counterparty { max-width: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; color: var(--muted); font-size: .86rem; font-weight: 700; }
  .instrument { position: relative; display: grid; grid-template-columns: 1fr auto 8ch; align-items: center; gap: 8px; min-height: 56px; font-size: .9rem; padding: 6px 10px; border-bottom: 1px solid var(--hair); }
  .instrument button { justify-content: start; text-align: left; }
  .instrument button::after { content: ''; position: absolute; inset: 0; }
  .instrument b { text-align: right; }
  .marked { background: color-mix(in srgb, var(--violet) 7%, transparent); box-shadow: inset 3px 0 var(--violet); }
  .marked button { color: var(--violet); }
  .history th { padding-left: 9px; }
  dl { display: flex; flex-wrap: wrap; gap: 12px 32px; margin: 26px 0 6px; }
  dd { margin: 0; font-size: 1.2rem; font-weight: 800; }
  main > .help { margin-top: 26px; }
  @container board (width < 23rem) {
    .instrument { grid-template-columns: 1fr auto; }
    .instrument svg { display: none; }
    .history table { font-size: .72rem; }
    .history th { padding-left: 5px; }
  }
</style>
