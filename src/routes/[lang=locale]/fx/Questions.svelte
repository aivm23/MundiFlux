<script lang="ts">
  import { featuredEvents } from '../../../lib/events.ts';
  import { cofer } from '../../../lib/reserves.ts';
  import Reserves from './Reserves.svelte';
  import type { Session } from '../../../lib/ecb.ts';
  import Converter from './Converter.svelte';
  import Episode from './Episode.svelte';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';
  import PortfolioExample from './PortfolioExample.svelte';
  import ReadingDialog from './ReadingDialog.svelte';
  import QuestionCatalog from '../QuestionCatalog.svelte';
  import QuestionCard from '../QuestionCard.svelte';

  let { days, sessions, invest, prices }: {
    days: string[]; sessions: Session[]; invest: () => void; prices: () => void;
  } = $props();
  const events = $derived(featuredEvents(days));
  const { t, date } = $derived(ui());
  const latest = $derived(date(sessions.at(-1)!.date));
  let converterKey = $state<symbol>();
  let episode = $state<number>();
  const tabs: HTMLButtonElement[] = [];
  let example = $state(false);
  let reservesOpen = $state(false);
  let reserve = $state<string>();

  function openConverter() {
    converterKey = Symbol();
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

<QuestionCatalog>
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
  <QuestionCard icon="chart" category={t.calculator} question={t.investmentQuestion}
    context={`${t.exit} · ${latest}`} action={t.estimateSale} onclick={invest} />
  <QuestionCard icon="table" category={t.cashExample} question={t.cashQuestion}
    context={`60/40 · ${t.cashDetail}`} action={t.showExample} onclick={() => example = true} />
  <QuestionCard icon="mosaic" category={t.reserves.category} question={t.reserves.title}
    context={t.reserves.period(cofer.year, cofer.quarter)} action={t.reserves.open} onclick={() => reservesOpen = true} />
  <QuestionCard icon="book" category={t.prices.open} question={t.prices.question}
    context={`${t.prices.index} · Eurostat`} action={t.showExample} onclick={prices} />
  <QuestionCard icon="swap" category={t.converter.title} question={t.converter.question}
    context={`${t.converter.reference} · ${latest}`} action={t.converter.open} onclick={openConverter} />
</QuestionCatalog>

{#key converterKey}
  {#if converterKey}<Converter {sessions} onclose={() => converterKey = undefined} />{/if}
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

<style>
  [role=tablist] { display: flex; gap: 6px; margin: 6px 0 16px; border-bottom: 1px solid var(--hair); }
  [role=tab] { flex: 1; min-height: 46px; padding: 8px; font-size: .94rem; color: var(--muted); text-wrap: balance; }
  [role=tab]:hover { background: var(--tint); }
  [role=tab][aria-selected=true] { color: var(--violet); box-shadow: inset 0 -3px var(--violet); background: var(--tint); }
  @media (max-width: 640px) {
    [role=tablist] { gap: 2px; }
    [role=tab] { padding: 8px 3px; font-size: .8rem; line-height: 1.3; }
  }
</style>
