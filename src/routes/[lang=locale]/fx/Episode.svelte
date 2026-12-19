<script lang="ts">
  import type { FeaturedEvent } from '../../../lib/events.ts';
  import type { Selection } from '../../../lib/view.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';

  let { event, days, at, select, reset, returning }: {
    event: FeaturedEvent; days: string[]; at: number;
    select: (patch: Partial<Selection>) => void; reset: () => void; returning: boolean;
  } = $props();
  const { date, t } = $derived(ui());
  const story = $derived(t.stories[event.id]);
</script>

<section aria-labelledby="event-title">
  <div class="intro">
    <h2 id="event-title">{story.title}</h2>
    <button id="return" onclick={reset}>
      <Icon name="previous" size={15} /> {returning ? t.backToComparison : t.reset}
    </button>
  </div>
  <p>{story.description}</p>
  <p class="note">{story.caution} <a href={event.url}>{story.source} <Icon name="link" size={13} /></a></p>
  <div class="sessions" role="group" aria-label={t.episodeSessions}>
    {#each story.steps as label, i}
      {@const session = event.window.base + i}
      <button aria-pressed={session === at} onclick={() => select({ at: session })}>
        {label}<span>{date(days[session])}</span>
      </button>
    {/each}
  </div>
</section>

<style>
  section { margin-bottom: 18px; padding: 8px 18px 16px; background: var(--tint); border-left: 3px solid var(--jade); font-size: .87rem; }
  .intro { display: flex; align-items: center; flex-wrap: wrap; gap: 0 12px; }
  h2 { scroll-margin-top: 24px; font-size: 1.06rem; letter-spacing: -.025em; margin-right: auto; }
  .intro button { min-height: 44px; color: var(--violet); gap: 4px; }
  p { max-width: 78ch; }
  .note { color: var(--muted); margin: 6px 0 12px; font-size: .8rem; }
  a { color: var(--violet); font-weight: 700; }
  .sessions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .sessions button { display: grid; gap: 2px; padding: 7px 2px; background: var(--surface); border-radius: 8px; }
  .sessions button[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--violet); color: var(--violet); }
  span { font-size: .78rem; color: var(--muted); font-weight: 600; }
  @media (max-width: 520px) {
    section { padding: 12px 9px; font-size: .82rem; }
    .sessions button { font-size: .77rem; }
    .sessions span { font-size: .7rem; }
  }
</style>
