<script lang="ts">
  import { dispersion } from '../../../lib/analysis.ts';
  import type { Currency } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';

  let { current, start, cursor }: {
    current: Record<Currency, number>; start: string; cursor: string;
  } = $props();

  let open = $state(false);
  const { t, locale } = $derived(ui());
  const percent = $derived(new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const spread = $derived(dispersion(current));
</script>

<details bind:open>
  <summary>
    <span class="period"><b>{t.analysis}</b> <span>{start} – {cursor}</span></span>
    <span class="measure">{t.dispersion} <strong>{percent.format(spread.rms)}</strong></span>
    <span class="toggle"><Icon name="down" /></span>
  </summary>
  {#if open}
    <section aria-labelledby="spread-title">
      <h2 id="spread-title">{t.spreadQuestion}</h2>
      <p>{t.spreadMeaning}</p>
      <table>
        <caption class="sr">{t.spreadTitle}</caption>
        <tbody>
          <tr><th scope="row">{t.dispersion}<small>{t.spreadDefinition}</small></th><td>{percent.format(spread.rms)}</td></tr>
          <tr><th scope="row">{t.iqr}<small>{t.iqrDefinition}</small></th><td>{percent.format(spread.iqr)}</td></tr>
        </tbody>
      </table>
      <p>{t.analysisNote}</p>
    </section>
  {/if}
</details>

<style>
  details { margin-top: 26px; border-top: 1px solid var(--hair); }
  summary, .period, .measure { display: flex; align-items: center; gap: 6px 16px; }
  summary { cursor: pointer; padding: 16px 0; }
  summary::-webkit-details-marker { display: none; }
  .period, .measure { flex-wrap: wrap; color: var(--muted); font-size: .88rem; }
  .period { margin-right: auto; }
  b, strong { color: var(--ink); font-size: 1.06rem; font-weight: 800; }
  .toggle { display: flex; color: var(--violet); }
  details[open] .toggle { transform: rotate(180deg); }
  section { max-width: 65ch; padding-block: 12px; }
  h2 { font-size: 1.1rem; }
  p, small { color: var(--muted); font-size: .86rem; line-height: 1.6; }
  p { margin-top: 8px; }
  table { margin-block: 12px; }
  th { white-space: normal; padding-left: 0; }
  small { display: block; font-weight: 500; }
  td { font-weight: 800; padding-right: 0; }
  @media (max-width: 680px) {
    summary { display: grid; grid-template-columns: 1fr auto; }
    .toggle { grid-area: 1 / 2 / 3; }
  }
</style>
