<script lang="ts" module>
  export function francAnnouncement(days: string[]) {
    const i = days.indexOf('2015-01-15');
    if (days[i - 1] === '2015-01-14' && days[i + 1] === '2015-01-16') return i;
  }
</script>

<script lang="ts">
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import type { Selection } from '../../../lib/view.ts';
  import { ui } from '../../../lib/i18n.ts';

  const { date, t } = $derived(ui());

  let { days, announcement, base, end, at, select, reset }: {
    days: string[]; announcement: number; base: number; end: number; at: number;
    select: (patch: Partial<Selection>) => void; reset: () => void;
  } = $props();

  const active = $derived(base === announcement - 1 && end === announcement + 1);

  function open() {
    select({ from: 'CHF', to: 'EUR', base: announcement - 1, at: announcement, end: announcement + 1 });
  }
</script>

<section class="episode" aria-labelledby="franc-title">
  <div class="intro">
    <Flag code="CHF" size={27} />
    <div>
      <span>CHF/EUR · <time datetime={days[announcement]}>{date(days[announcement])}</time></span>
      <h3 id="franc-title">{t.episode}</h3>
    </div>
    <button class="action" onclick={active ? reset : open}>
      {active ? t.reset : t.explore} <Icon name={active ? 'previous' : 'next'} size={15}/>
    </button>
  </div>
  {#if active}
    <p>{t.announcement}</p>
    <div class="sessions" role="group" aria-label={t.episodeSessions}>
      {#each t.steps as label, i}
        {@const session = base + i}
        <button aria-pressed={session === at} onclick={() => select({ at: session })}>
          {label}<span>{date(days[session])}</span>
        </button>
      {/each}
    </div>
    <p>{t.caution}</p>
    <a href="https://www.snb.ch/public/asset/en/www-snb-ch/publications/communication/press-releases/2015/pre_20150115/publications0_en/pre_20150115.en.pdf">
      {t.release} <Icon name="link" size={14}/>
    </a>
  {/if}
</section>

<style>
  .episode { margin-top: 14px; padding: clamp(16px, 1.6vw, 24px); background: var(--tint); border-radius: 12px; font-size: .9rem; }
  .intro { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
  .intro > div { flex: 1 0 145px; }
  h3 { margin: 3px 0 0; font-size: 1.06rem; letter-spacing: -.025em; }
  span { font-size: .78rem; color: var(--muted); font-weight: 600; }
  .action { margin-left: auto; min-height: 44px; color: var(--violet); gap: 4px; }
  p { max-width: 75ch; margin: 12px 0; line-height: 1.55; }
  .sessions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .sessions button { display: grid; gap: 2px; padding: 9px 3px; background: var(--surface); border-radius: 8px; }
  .sessions button[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--violet); color: var(--violet); }
  a { display: inline-flex; align-items: center; gap: 5px; color: var(--violet); font-weight: 700; }
  @media (min-width: 1011px) {
    .episode { display: grid; grid-template-columns: 1fr 40%; column-gap: 32px; }
    .intro { grid-column: 1 / -1; }
    .sessions { grid-column: 2; grid-row: 2 / 5; align-self: center; }
    .sessions button { padding-block: 15px; }
    a { justify-self: start; }
  }
  @media (max-width: 410px) {
    .episode { padding: 12px; }
    .sessions button { font-size: .77rem; }
    .sessions span { font-size: .7rem; }
  }
</style>
