<script lang="ts">
  import { line } from 'd3-shape';
  import { afterNavigate } from '$app/navigation';
  import { currencies, exchange, levels, ranking, type Currency } from '../../../lib/fx.ts';
  import type { Session } from '../../../lib/ecb.ts';
  import { normalizeEnd, periods, startOf, type Selection } from '../../../lib/view.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import Plot from './Plot.svelte';
  import DateRange from './DateRange.svelte';
  import Crosses from './Crosses.svelte';
  import { tick } from 'svelte';
  import Episode, { featuredEvents } from './Episode.svelte';
  import PortfolioExample from './PortfolioExample.svelte';
  import Analysis from './Analysis.svelte';

  let { sessions, days, selected, choose, explain, invest }: {
    sessions: Session[]; days: string[]; selected: Selection;
    choose: (s?: Selection) => void | Promise<void>; explain: () => void; invest: () => void;
  } = $props();

  const { t, change, date, index, price, names } = $derived(ui());
  const from = $derived(selected.from);
  const to = $derived(selected.to);
  const base = $derived(selected.base);
  const last = $derived(days.length - 1);
  const end = $derived(selected.end ?? last);
  const first = $derived(sessions[base].quotes);
  const series = $derived(sessions.slice(base, end + 1).map(s => levels(first, s.quotes)));
  const windows = $derived(periods.map(label => ({ label, base: startOf(days, label) })));
  let preview = $state<number | null>(null);
  let playhead = $state<number | null>(null);
  let speed = $state(0);
  const nextSpeed = $derived(speed > 0 && speed < 16 ? speed * 2 : 1);
  const playbackLabel = $derived(speed ? t.speed(speed, nextSpeed) : t.play);
  let playButton: HTMLButtonElement;
  let pauseButton = $state<HTMLButtonElement>();
  let table = $state(false);
  let example = $state(false);
  let chartButton: HTMLButtonElement;
  let tableButton: HTMLButtonElement;
  let studio: HTMLElement;
  const events = $derived(featuredEvents(days, t));
  const active = $derived(events.find(({ window: w }) =>
    w.from === from && w.to === to && w.base === base && w.end === end));
  let previous = $state.raw<{ selection?: Selection; table: boolean; hash: string }>();
  let highlight = $state<Currency>();
  // Navigation can replace the interval before afterNavigate clears the old frame.
  const inRange = (i: number | null) => i !== null && i >= base && i <= end ? i : null;
  const frame = $derived(inRange(playhead));
  const at = $derived(inRange(preview) ?? frame ?? selected.at);
  const skipped = $derived.by(() => {
    if (at === base) return '';
    const day = 86_400_000;
    const start = Date.parse(days[at - 1]) + day;
    const finish = Date.parse(days[at]) - day;
    if (start > finish) return '';
    const label = (time: number) => date(new Date(time).toISOString());
    return t.skipped(start === finish ? label(start) : label(start) + ' – ' + label(finish));
  });
  const current = $derived(series[at - base]);
  const factor = $derived(current[from] / current[to]);
  const rate = $derived(exchange(sessions[at].quotes, from, to));
  const order = $derived(ranking(first, sessions[selected.at].quotes));
  const rows = $derived.by(() => {
    if (at === selected.at) return order;
    const live = ranking(first, sessions[at].quotes);
    return order.map(row => live.find(r => r.code === row.code)!);
  });

  // Use one scale per sparkline to show direction, not relative magnitude.
  function spark(code: Currency) {
    const length = Math.min(series.length, 64);
    const samples = Array.from({ length }, (_, i) => series[Math.round((series.length - 1) * i / (length - 1))][code]);
    const min = Math.min(...samples);
    const range = Math.max(...samples) - min || 1;
    return line<number>().x((_, i) => i * 63 / (length - 1)).y(v => 20 - 18 * (v - min) / range)(samples);
  }
  const sparks = $derived(Object.fromEntries(currencies.map(c => [c, spark(c)])));

  function inspect(i: number | null) {
    if (!speed) preview = frame !== null && i !== null && i > frame ? null : i;
  }

  function stopPlayback() {
    if (document.activeElement === pauseButton) playButton.focus({ preventScroll: true });
    speed = 0;
  }

  function clearPreview() {
    stopPlayback();
    playhead = null;
    preview = null;
  }

  function select(patch: Partial<Selection>) {
    const next = { ...selected, at: frame ?? selected.at, ...patch };
    clearPreview();
    choose(normalizeEnd(next, days));
  }

  async function explore(period: Selection) {
    const selection = frame !== null ? { ...selected, at: frame } : location.hash ? selected : undefined;
    const origin = active ? previous : { selection, table, hash: location.hash };
    clearPreview();
    table = false;
    await choose(normalizeEnd({ ...period, crosses: selected.crosses }, days));
    previous = origin;
    // Measure after the return label wraps; keep the event and the whole plot together.
    await tick();
    studio.querySelector<HTMLButtonElement>('#return')?.focus({ preventScroll: true });
    const plot = studio.querySelector('.plot');
    const height = plot && plot.getBoundingClientRect().bottom - studio.getBoundingClientRect().top;
    const target = height && height >= innerHeight ? studio.querySelector('#event-title') : studio;
    target?.scrollIntoView();
  }

  async function returnToComparison() {
    clearPreview();
    table = previous?.table ?? false;
    await choose(previous?.selection);
    await tick();
    (table ? tableButton : chartButton).focus({ preventScroll: true });
    studio.scrollIntoView();
  }

  // Back or a manual change of period can also leave the guided view.
  $effect(() => {
    if (!active && previous) {
      if (location.hash === previous.hash) table = previous.table;
      previous = undefined;
    }
  });

  function finish(session: number) {
    if (session === selected.at) clearPreview();
    else select({ at: session });
  }

  function playOrAccelerate() {
    if (!speed) {
      preview = null;
      const start = frame ?? selected.at;
      playhead = start === end ? base : start;
    }
    speed = nextSpeed;
  }

  function pause() {
    stopPlayback();
    if (at !== selected.at) choose({ ...selected, at });
  }

  // Preview only: keep history, the shared link and row order at the confirmed date.
  $effect(() => {
    if (!speed) return;
    // At 16× each step takes 62.5 ms. Round the deadline, not every interval.
    const interval = 1000 / speed;
    let due = performance.now() + interval;
    let timer = window.setTimeout(advance, Math.ceil(interval));
    function advance() {
      if (at + 1 >= end) return finish(end);
      playhead = at + 1;
      const now = performance.now();
      due += interval;
      if (due <= now) due = now + interval;
      timer = window.setTimeout(advance, Math.ceil(due - now));
    }
    return () => window.clearTimeout(timer);
  });

  afterNavigate(({ type }) => {
    // Only a local pause can keep the frame. Back may restore another pair on the same day.
    if (type !== 'goto' || speed || frame !== selected.at) clearPreview();
  });

  function setCurrency(side: 'from' | 'to', code: Currency) {
    if (code === (side === 'from' ? to : from)) select({ from: to, to: from });
    else select({ [side]: code });
  }
</script>

{#snippet picker(side: 'from' | 'to', code: Currency)}
  <div class="picker">
    <Flag {code} size={30} /><b>{code}</b><Icon name="down" />
    <select aria-label={side === 'from' ? t.fromCurrency : t.toCurrency} value={code}
      onchange={e => setCurrency(side, e.currentTarget.value as Currency)}>
      {#each currencies as c}<option value={c}>{c} · {names.of(c)}</option>{/each}
    </select>
  </div>
{/snippet}

<svelte:window onhashchange={clearPreview} />
<svelte:document onvisibilitychange={() => { if (document.hidden) stopPlayback(); }} />

<div class="board" class:crosses={selected.crosses}>
  <section class="studio" bind:this={studio} aria-label={t.comparator}>
    <div class="pair">
      <div class="pickers">
        {@render picker('from', from)}
        <button class="swap" aria-label={t.swap} onclick={() => select({ from: to, to: from })}><Icon name="swap" size={20}/></button>
        {@render picker('to', to)}
      </div>
      <div class="quote">
        <strong data-testid="rate">1 {from} = {price(rate)} {to}</strong>
        <b class="change" data-testid="change" class:loss={factor < 1}>{change(factor)}</b>
      </div>
    </div>
    <div class="tools">
      <div class="periods" role="group" aria-label={t.period}>
        {#each windows as period}
          <button aria-pressed={base === period.base && end === last}
            onclick={() => select({ base: period.base, end: last, at: last })}>{t.preset(period.label)}</button>
        {/each}
      </div>
      <DateRange {days} {base} {end} custom={end !== last || !windows.some(w => w.base === base)}
        apply={range => select({ ...range, at: range.end })} />
      <div class="modes" role="group" aria-label={t.display}>
        <button bind:this={chartButton} aria-label={t.chart} title={t.chart} aria-pressed={!table} onclick={() => table = false}><Icon name="chart" /></button>
        <button bind:this={tableButton} aria-label={t.table} title={t.table} aria-pressed={table} onclick={() => table = true}><Icon name="table" /></button>
      </div>
    </div>
    {#if active}
      <Episode event={active} {days} {at} {select}
        returning={!!previous} reset={returnToComparison} />
    {/if}
    <div class="legend">
      <span><i class="stroke"></i>{from} <b>{index(current[from])}</b></span>
      <span><i class="stroke second"></i>{to} <b>{index(current[to])}</b></span>
      <button onclick={explain}>Base 100 <Icon name="info" size={15}/></button>
    </div>
    {#if table}
      <div class="history">
        <table>
          <caption class="sr">{t.history(from, to)}</caption>
          <thead><tr><th>{t.day}</th><th>{from}</th><th>{to}</th><th>{from}/{to}</th></tr></thead>
          <tbody>
            {#each Array(Math.min(at - base + 1, 12)) as _, i}
              {@const point = series[at - base - i]}
              <tr>
                <th scope="row">{date(days[at - i])}</th>
                <td>{index(point[from])}</td><td>{index(point[to])}</td>
                <td>{price(exchange(sessions[at - i].quotes, from, to))}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <Plot {series} {from} {to} {base} {days} {at} {highlight} {frame}
        {inspect} commit={i => select({ at: i })} />
    {/if}
    <div class="ruler">
      <div class="date"><Icon name="calendar" size={16}/>{date(days[base])}</div>
      <div class="slider">
        <button class="playback" bind:this={playButton} aria-label={playbackLabel} title={playbackLabel}
          onclick={playOrAccelerate}>
          {#if speed}{speed}×{:else}<Icon name="play" size={20} />{/if}
        </button>
        {#if speed}
          <button class="playback pause" bind:this={pauseButton} aria-label={t.pause} title={t.pause}
            onclick={pause}><Icon name="pause" size={20} /></button>
        {/if}
        <input type="range" min={base} max={end} value={at} aria-label={t.session}
          aria-valuetext={date(days[at])} oninput={e => { clearPreview(); preview = +e.currentTarget.value; }}
          onchange={e => select({ at: +e.currentTarget.value })} />
      </div>
      <div class="steppers">
        <button aria-label={t.previous} disabled={at === base} onclick={() => select({ at: at - 1 })}><Icon name="previous" size={16}/></button>
        <strong>{date(days[at])}</strong>
        <!-- Native disabled would blur this button when playback reaches the end. -->
        <button aria-label={t.next} aria-disabled={at === end} tabindex={at === end ? -1 : 0}
          onclick={() => { if (at < end) select({ at: at + 1 }); }}><Icon name="next" size={16}/></button>
      </div>
    </div>
    <p class="reading" aria-live={!speed && preview === null && at === selected.at ? 'polite' : 'off'}>
      {#if skipped}<span>{skipped}</span>{/if}
      {#if at === base}
        {t.base}
      {:else}
        <strong>{from}</strong> {t.performance(factor)} <strong>{to}</strong>.
        {#if current[from] > 100 && current[to] > 100}{t.bothUp}
        {:else if current[from] < 100 && current[to] < 100}{t.bothDown}
        {:else}{t.breadth(from, rows.find(r => r.code === from)!.wins)}{/if}
      {/if}
    </p>
  </section>
  <aside>
    <h2 class="sr">{selected.crosses ? t.crosses : t.ranking}</h2>
    <div class="between">
      <div class="readings" role="group" aria-label={t.views}>
        <button aria-pressed={!selected.crosses} onclick={() => select({ crosses: false })}>{t.ranking}</button>
        <button aria-pressed={!!selected.crosses} onclick={() => select({ crosses: true })}>{t.crosses}</button>
      </div>
      <button class="help" onclick={explain} aria-label={t.help}>MF11 <Icon name="info" size={15}/></button>
    </div>
    {#if selected.crosses}
      <Crosses {series} {current} {from} {to} start={date(days[base])} cursor={date(days[at])} end={date(days[end])}
        choose={(from, to) => select({ from, to })} />
    {:else}
      <table class="ranks">
        <caption class="sr">{t.rankingTitle(date(days[base]), date(days[at]))}</caption>
        <thead><tr>
          <th scope="col">{t.rank}</th><th scope="col">{t.currency}</th>
          <th class="mini" scope="col" title={t.trend}><span class="sr">{t.trend}</span></th>
          <th scope="col">{t.change}</th><th scope="col">{t.beats}</th>
        </tr></thead>
        <tbody>
          {#each rows as row (row.code)}
            {@const code = row.code}
            <tr class:first={code === from} class:second={code === to}>
              <td>{row.rank}</td>
              <th scope="row">
                <button title={names.of(code)} aria-label="{t.compare} {code}" onclick={() => setCurrency('from', code)}
                  onmouseenter={() => highlight = code} onmouseleave={() => highlight = undefined}
                  onfocus={() => highlight = code} onblur={() => highlight = undefined}>
                  <Flag {code}/>{code}
                </button>
              </th>
              <td class="mini">
                <svg aria-hidden="true" viewBox="-1 0 65 22"><path d={sparks[code]} fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/></svg>
              </td>
              <td class:gain={row.level > 100} class:loss={row.level < 100}>{change(row.level / 100)}</td>
              <td>{row.wins}/10</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </aside>
</div>

<section class="questions" aria-labelledby="questions">
  <h2 id="questions" tabindex="-1">{t.exploreQuestions}</h2>
  <Analysis {series} {days} {base} {at} committed={selected.at} />

  <div class="options">
    {#if events.length}
      <section class="events" aria-labelledby="events-title">
        <h2 id="events-title" class="category"><Icon name="calendar" />{t.events}</h2>
        {#each events as event, i}
          <section aria-labelledby="question-{i}">
            <h3 id="question-{i}">{event.question}</h3>
            <span>{event.window.from}/{event.window.to} · {date(days[event.window.at])}</span>
            <button aria-describedby="question-{i}" onclick={() => explore(event.window)}>
              {t.explore} <Icon name="next" size={15} />
            </button>
          </section>
        {/each}
      </section>
    {/if}
    <button aria-haspopup="dialog" onclick={invest}>
      <span class="category"><Icon name="chart" />{t.calculator}</span>
      <b>{t.investmentQuestion}</b>
      <span>{t.purchased} · USD</span>
      <span class="action">{t.estimateSale} <Icon name="next" size={15} /></span>
    </button>
    <button aria-expanded={example} onclick={() => example = !example}>
      <span class="category"><Icon name="table" />{t.cashExample}</span>
      <b>{t.cashQuestion}</b>
      <span>60/40 · {t.cashDetail}</span>
      <span class="action">{example ? t.hideExample : t.showExample} <Icon name="down" size={15} /></span>
    </button>
  </div>
  {#if example}<PortfolioExample />{/if}
</section>

<style>
  .questions { margin-top: 32px; }
  #questions { scroll-margin-top: 16px; font-size: clamp(1.5rem, 2.3vw, 2rem); margin-bottom: 16px; }
  .options { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
  .options > * { padding: 22px; }
  .options > * + * { border-left: 1px solid var(--hair); }
  .options > button, .events section { display: flex; flex-direction: column; align-items: flex-start; justify-content: start; text-align: left; gap: 6px; }
  .events { display: flex; flex-direction: column; }
  .events section { position: relative; flex: 1; }
  .events section + section { border-top: 1px solid var(--hair); padding-top: 12px; margin-top: 12px; }
  .options span, .category { font-size: .83rem; color: var(--muted); font-weight: 600; }
  .options .category { display: flex; gap: 8px; align-items: center; font-weight: 800; color: var(--rise); letter-spacing: 0; }
  .options > button:first-of-type .category { color: var(--violet); }
  .options b, h3 { font-size: 1.1rem; font-weight: 780; line-height: 1.35; letter-spacing: -.025em; max-width: 32ch; text-wrap: balance; margin: 8px 0 0; }
  .events h3 { margin-top: 14px; }
  .events button, .options .action { display: flex; align-items: center; gap: 4px; color: var(--violet); font-size: .87rem; font-weight: 750; min-height: 44px; margin-top: auto; }
  .events button::after { content: ''; position: absolute; inset: 0; }
  .options > button:hover, .events:has(button:hover), .options > button[aria-expanded=true] { background: var(--tint); }
  .options > button[aria-expanded=true] :global(.action svg) { transform: rotate(180deg); }
  @media (max-width: 760px) {
    .options { grid-auto-flow: row; }
    .options > * { padding: 16px 0 8px; }
    .options > * + * { border-left: 0; border-top: 1px solid var(--hair); }
    .options b, h3 { max-width: none; font-size: 1.03rem; }
  }
</style>
