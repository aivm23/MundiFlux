<script lang="ts">
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import type { Selection } from '../../../lib/view.ts';
  import { date } from '../../../lib/format.ts';

  let { days, base, end, at, select, reset }: {
    days: string[]; base: number; end: number; at: number;
    select: (patch: Partial<Selection>) => void; reset: () => void;
  } = $props();

  const announcement = $derived(days.indexOf('2015-01-15'));
  const available = $derived(days[announcement - 1] === '2015-01-14' && days[announcement + 1] === '2015-01-16');
  const active = $derived(base === announcement - 1 && end === announcement + 1);

  function open() {
    select({ from: 'CHF', to: 'EUR', base: announcement - 1, at: announcement, end: announcement + 1 });
  }
</script>

{#if available}
  <section class="episode" aria-labelledby="franc-title">
    <div class="intro">
      <Flag code="CHF" size={27} />
      <div>
        <span>CHF/EUR · {date(days[announcement])}</span>
        <h2 id="franc-title">El franco suizo en enero de 2015</h2>
      </div>
      <button class="action" onclick={active ? reset : open}>
        {active ? 'Restablecer' : 'Explorar'} <Icon name={active ? 'previous' : 'next'} size={15}/>
      </button>
    </div>
    {#if active}
      <p>El 15 de enero, el Banco Nacional Suizo retiró el tipo de cambio mínimo de 1,20 CHF por euro.</p>
      <div class="sessions" role="group" aria-label="Sesiones del episodio">
        {#each ['Antes', 'Anuncio', 'Después'] as label, i}
          {@const session = base + i}
          <button aria-pressed={session === at} onclick={() => select({ at: session })}>
            {label}<span>{date(days[session])}</span>
          </button>
        {/each}
      </div>
      <p>Compara cada sesión con el día 14. Estas referencias diarias no demuestran causalidad ni movimientos de capital.</p>
      <a href="https://www.snb.ch/public/asset/en/www-snb-ch/publications/communication/press-releases/2015/pre_20150115/publications0_en/pre_20150115.en.pdf">
        Comunicado del Banco Nacional Suizo (PDF) <Icon name="link" size={14}/>
      </a>
    {/if}
  </section>
{/if}

<style>
  .episode { margin-top: 20px; padding: 14px 16px; background: var(--tint); border-radius: 12px; font-size: .86rem; }
  .intro { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
  .intro > div { flex: 1 0 145px; }
  h2 { font-size: .97rem; letter-spacing: -.02em; }
  span { font-size: .78rem; color: var(--muted); font-weight: 600; }
  .action { margin-left: auto; min-height: 38px; color: var(--violet); gap: 4px; }
  p { margin: 12px 0; }
  .sessions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .sessions button { display: grid; gap: 2px; padding: 9px 3px; background: var(--surface); border-radius: 8px; }
  .sessions button[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--violet); color: var(--violet); }
  a { color: var(--violet); font-weight: 700; }
  @media (max-width: 410px) {
    .episode { padding: 12px; }
    .sessions span { font-size: .7rem; }
  }
</style>
