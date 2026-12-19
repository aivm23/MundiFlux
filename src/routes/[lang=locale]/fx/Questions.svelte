<script lang="ts">
  import { featuredEvents, type FeaturedEvent } from '../../../lib/events.ts';
  import type { Session } from '../../../lib/ecb.ts';
  import Episode from './Episode.svelte';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';
  import PortfolioExample from './PortfolioExample.svelte';
  import ReadingDialog from './ReadingDialog.svelte';

  let { days, sessions, invest }: {
    days: string[]; sessions: Session[]; invest: () => void;
  } = $props();
  const events = $derived(featuredEvents(days));
  let episode = $state.raw<FeaturedEvent>();
  const { t } = $derived(ui());
  let example = $state(false);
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
          <button aria-haspopup="dialog" aria-describedby="event-question" onclick={() => episode = events[0]}>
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
  </div>
  {#if episode}
    <ReadingDialog title={t.events} onclose={() => episode = undefined}>
      <div class="selector">
        <label for="event-select">{t.episode}</label>
        <select id="event-select" bind:value={episode}>
          {#each events as event}
            <option value={event}>{t.stories[event.id].title}</option>
          {/each}
        </select>
      </div>
      {#key episode.id}
        <Episode event={episode} {days} {sessions} />
      {/key}
    </ReadingDialog>
  {/if}
  {#if example}
    <ReadingDialog title={t.cashQuestion} onclose={() => example = false}>
      <PortfolioExample />
    </ReadingDialog>
  {/if}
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
  .selector { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin: 6px 0; font-weight: 700; font-size: .88rem; }
  select { min-height: 44px; max-width: 100%; padding: 0 10px; border: 1px solid var(--hair); border-radius: 8px; background: var(--tint); }
  .options span, .category { font-size: .83rem; color: var(--muted); font-weight: 600; }
  .options .category { display: flex; gap: 8px; align-items: center; font-weight: 800; color: var(--rise); letter-spacing: 0; }
  .options > button:first-of-type .category { color: var(--violet); }
  .options b, h3 { font-size: 1.1rem; font-weight: 780; line-height: 1.35; letter-spacing: -.025em; max-width: 32ch; text-wrap: balance; margin: 8px 0 0; }
  .events h3 { margin-top: 14px; }
  .events button, .options .action { display: flex; align-items: center; gap: 4px; color: var(--violet); font-size: .87rem; font-weight: 750; min-height: 44px; margin-top: auto; }
  .events button::after { content: ''; position: absolute; inset: 0; }
  .options > button:hover, .events:has(button:hover) { background: var(--tint); }
  @media (max-width: 760px) {
    .options { grid-auto-flow: row; }
    .options > * { padding: 16px 0 8px; }
    .options > * + * { border-left: 0; border-top: 1px solid var(--hair); }
    .options b, h3 { max-width: none; font-size: 1.03rem; }
  }
</style>
