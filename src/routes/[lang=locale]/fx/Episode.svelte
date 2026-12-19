<script lang="ts">
  import type { Session } from '../../../lib/ecb.ts';
  import type { FeaturedEvent } from '../../../lib/events.ts';
  import { exchange, levels, ranking } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';
  import Plot from './Plot.svelte';

  let { event, days, sessions }: { event: FeaturedEvent; days: string[]; sessions: Session[] } = $props();
  const { date, t, price, index, change } = $derived(ui());
  const story = $derived(t.stories[event.id]);
  const { from, to, base, end } = $derived(event.window);
  const first = $derived(sessions[base].quotes);
  const series = $derived(sessions.slice(base, end + 1).map(s => levels(first, s.quotes)));
  let selected = $derived(event.window.at);
  let preview = $state<number | null>(null);
  const at = $derived(preview ?? selected);
  const current = $derived(series[at - base]);
  const factor = $derived(current[from] / current[to]);
  const quotes = $derived(sessions[at].quotes);
  const wins = $derived(ranking(first, quotes).find(row => row.code === from)!.wins);

  function select(session: number) {
    selected = session;
    preview = null;
  }
</script>

<div class="episode">
  <p>{story.description}</p>
  <div class="sessions" role="group" aria-label={t.episodeSessions}>
    {#each t.episodeSteps(story.step) as label, i}
      {@const session = base + i}
      <button aria-pressed={session === selected} onclick={() => select(session)}>
        {label}<span>{date(days[session])}</span>
      </button>
    {/each}
  </div>
  <div class="values" aria-live={preview === null ? 'polite' : 'off'}>
    <div class="quote">
      <strong>1 {from} = {price(exchange(quotes, from, to))} {to}</strong>
      <b class="change" class:loss={factor < 1}>{change(factor)}</b>
    </div>
    <div class="legend">
      <span><i class="stroke"></i>{from} <b>{index(current[from])}</b></span>
      <span><i class="stroke second"></i>{to} <b>{index(current[to])}</b></span>
      <small>MF11 · Base 100</small>
    </div>
  </div>
  <Plot {series} {from} {to} {base} {days} {at} frame={null} inspect={i => preview = i} commit={select} />
  <p>{at === base ? t.base : t.breadth(from, wins)}</p>
  <p class="note">{t.episodeNote(date(days[base]))} <a href={event.url}>{story.source} <Icon name="link" size={13} /></a></p>
</div>

<style>
  :global(dialog.consultation):has(.episode) { width: min(940px, 94vw); }
  .episode { --chart-height: clamp(200px, 33dvh, 335px); font-size: .93rem; }
  p { margin: 8px 0; }
  .note { color: var(--muted); font-size: .84rem; margin-bottom: 0; }
  a { color: var(--violet); font-weight: 700; }
  .sessions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 14px 0 18px; }
  .sessions button { display: grid; gap: 2px; padding: 8px 2px; background: var(--tint); border-radius: 8px; }
  .sessions button[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--violet); color: var(--violet); }
  .sessions span { font-size: .78rem; color: var(--muted); font-weight: 600; }
  .values { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
  .quote { padding: 0; border: 0; }
  .legend { gap: 14px; }
  @media (max-width: 520px) {
    .episode { font-size: .85rem; }
    .sessions button { font-size: .77rem; overflow-wrap: anywhere; }
    .sessions span, small { font-size: .7rem; }
  }
</style>
