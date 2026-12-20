<script lang="ts">
  import { featuredEvents } from '../../../lib/events.ts';
  import { cofer } from '../../../lib/reserves.ts';
  import Reserves from './Reserves.svelte';
  import type { Session } from '../../../lib/ecb.ts';
  import type { Pair, Selection } from '../../../lib/view.ts';
  import Converter from './Converter.svelte';
  import Episode from './Episode.svelte';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';
  import PortfolioExample from './PortfolioExample.svelte';
  import ReadingDialog from './ReadingDialog.svelte';

  let { days, sessions, selected, invest, prices }: {
    days: string[]; sessions: Session[]; selected: Selection; invest: () => void; prices: () => void;
  } = $props();
  const events = $derived(featuredEvents(days));
  const { t, date } = $derived(ui());
  let conversion = $state.raw<{ pair: Pair; session: Session }>();
  let episode = $state<number>();
  const tabs: HTMLButtonElement[] = [];
  let example = $state(false);
  let reservesOpen = $state(false);
  let reserve = $state<string>();

  function openConverter() {
    conversion = { pair: selected, session: sessions[selected.at] };
  }

  function moveTab(e: KeyboardEvent, index: number) {
    const count = events.length;
    let next: number;
    switch (e.key) {
      case 'ArrowRight': next = (index + 1) % count; break;
      case 'ArrowLeft': next = (index + count - 1) % count; break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    e.preventDefault();
    episode = next;
    tabs[next].focus();
  }
</script>

<section class="questions" aria-labelledby="questions">
  <h2 id="questions" tabindex="-1">{t.exploreQuestions}</h2>

  <div class="options">
    {#if events.length}
      <section class="events" aria-labelledby="events-title">
        <h2 id="events-title" class="category"><Icon name="calendar" />{t.events}</h2>
        <section aria-labelledby="event-question">
          <h3 id="event-question">{t.eventQuestion}</h3>
          <span>{events.map(({ window: w }) => w.from + '/' + w.to).join(' · ')}</span>
          <button aria-haspopup="dialog" aria-describedby="event-question" onclick={() => episode = 0}>
            {t.explore} <Icon name="next" size={15} />
          </button>
        </section>
      </section>
    {/if}
    <button aria-haspopup="dialog" onclick={invest}>
      <span class="category"><Icon name="chart" />{t.calculator}</span>
      <b>{t.investmentQuestion}</b>
      <span>{t.purchased} · USD</span>
      <span class="action">{t.estimateSale} <Icon name="next" size={15} /></span>
    </button>
    <button aria-haspopup="dialog" onclick={() => example = true}>
      <span class="category"><Icon name="table" />{t.cashExample}</span>
      <b>{t.cashQuestion}</b>
      <span>60/40 · {t.cashDetail}</span>
      <span class="action">{t.showExample} <Icon name="next" size={15} /></span>
    </button>
    <button aria-haspopup="dialog" onclick={() => reservesOpen = true}>
      <span class="category"><Icon name="mosaic" />{t.reserves.category}</span>
      <b>{t.reserves.title}</b>
      <span>{t.reserves.period(cofer.year, cofer.quarter)}</span>
      <span class="action">{t.reserves.open} <Icon name="next" size={15} /></span>
    </button>
    <button aria-haspopup="dialog" onclick={prices}>
      <span class="category"><Icon name="book" />{t.prices.open}</span>
      <b>{t.prices.question}</b>
      <span>{t.prices.index} · Eurostat</span>
      <span class="action">{t.showExample} <Icon name="next" size={15} /></span>
    </button>
    <button aria-haspopup="dialog" onclick={openConverter}>
      <span class="category"><Icon name="swap" />{t.converter.title}</span>
      <b>{t.converter.question}</b>
      <span>{selected.from} → {selected.to} · {date(days[selected.at])}</span>
      <span class="action">{t.converter.open} <Icon name="next" size={15} /></span>
    </button>
  </div>
  {#key conversion}
    {#if conversion}<Converter {...conversion} onclose={() => conversion = undefined} />{/if}
  {/key}
  {#if episode !== undefined}
    <ReadingDialog title={t.events} onclose={() => episode = undefined}>
      <div role="tablist" aria-label={t.episode}>
        {#each events as event, i}
          <button role="tab" id="tab-{event.id}" aria-controls="panel-{event.id}"
            aria-selected={episode === i} tabindex={episode === i ? 0 : -1}
            bind:this={tabs[i]} onclick={() => episode = i} onkeydown={e => moveTab(e, i)}>
            {t.stories[event.id].title}
          </button>
        {/each}
      </div>
      {#each events as event, i}
        <div role="tabpanel" id="panel-{event.id}" aria-labelledby="tab-{event.id}" hidden={episode !== i}>
          {#if episode === i}
            <Episode {event} {days} {sessions} />
          {/if}
        </div>
      {/each}
    </ReadingDialog>
  {/if}
  {#if example}
    <ReadingDialog title={t.cashQuestion} onclose={() => example = false}>
      <PortfolioExample />
    </ReadingDialog>
  {/if}
  {#if reservesOpen}
    <ReadingDialog title={t.reserves.title} onclose={() => reservesOpen = false}>
      <Reserves bind:selected={reserve} />
    </ReadingDialog>
  {/if}
</section>

<style>
  .questions { margin-top: 32px; }
  #questions { scroll-margin-top: 16px; font-size: clamp(1.5rem, 2.3vw, 2rem); margin-bottom: 16px; }
  .options { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .options > * { padding: 22px clamp(14px, 1.5vw, 22px); }
  @media (min-width: 1011px) {
    .options > :not(:nth-child(4n+1)) { border-left: 1px solid var(--hair); }
    .options > :nth-child(n+5) { border-top: 1px solid var(--hair); }
  }
  .options > button, .events section { display: flex; flex-direction: column; align-items: flex-start; justify-content: start; text-align: left; gap: 6px; }
  .events { display: flex; flex-direction: column; }
  .events section { position: relative; flex: 1; }
  [role=tablist] { display: flex; gap: 6px; margin: 6px 0 16px; border-bottom: 1px solid var(--hair); }
  [role=tab] { flex: 1; min-height: 46px; padding: 8px; font-size: .94rem; color: var(--muted); text-wrap: balance; }
  [role=tab]:hover { background: var(--tint); }
  [role=tab][aria-selected=true] { color: var(--violet); box-shadow: inset 0 -3px var(--violet); background: var(--tint); }
  .options span, .category { font-size: .83rem; color: var(--muted); font-weight: 600; }
  .options .category { display: flex; gap: 8px; align-items: center; font-weight: 800; color: var(--rise); letter-spacing: 0; }
  .options > button:nth-of-type(odd) .category { color: var(--violet); }
  .options b, h3 { font-size: 1.1rem; font-weight: 780; line-height: 1.35; letter-spacing: -.025em; max-width: 32ch; text-wrap: balance; margin: 8px 0 0; }
  .events h3 { margin-top: 14px; }
  .events button, .options .action { display: flex; align-items: center; gap: 4px; color: var(--violet); font-size: .87rem; font-weight: 750; min-height: 44px; margin-top: auto; }
  .events button::after { content: ''; position: absolute; inset: 0; }
  .options > button:hover, .events:has(button:hover) { background: var(--tint); }
  @media (min-width: 641px) and (max-width: 1010px) {
    .options { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .options > :nth-child(even) { border-left: 1px solid var(--hair); }
    .options > :nth-child(n+3) { border-top: 1px solid var(--hair); }
  }
  @media (max-width: 640px) {
    [role=tablist] { gap: 2px; }
    [role=tab] { padding: 8px 3px; font-size: .8rem; line-height: 1.3; }
    .options { grid-template-columns: minmax(0, 1fr); }
    .options > * { padding: 16px 0 8px; }
    .options > * + * { border-top: 1px solid var(--hair); }
    .options b, h3 { max-width: none; font-size: 1.03rem; }
  }
</style>
