<script lang="ts">
  import Correlations from './Correlations.svelte';
  import { correlations, dailyVolatility, dispersion } from '../../../lib/analysis.ts';
  import { currencies, type Currency } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';
  import Flag from '../../../lib/Flag.svelte';

  let { series, days, base, at, committed }: {
    series: Record<Currency, number>[]; days: string[]; base: number; at: number; committed: number;
  } = $props();

  let open = $state(false);
  const { t, date, locale, names } = $derived(ui());
  const percent = $derived(new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const count = $derived(at - base);
  const spread = $derived(dispersion(series[count]));
  const history = $derived(open ? dailyVolatility(series, days, base) : []);
  const sample = $derived(history[count]);
  const values = $derived(sample && typeof sample !== 'string' ? sample : null);
  const peak = $derived(values ? Math.max(...Object.values(values)) : 0);

  // As in the strength ranking, update ranks but keep rows still during preview.
  const order = $derived.by(() => {
    const scores = history[committed - base];
    if (!scores || typeof scores === 'string') return currencies;
    return [...currencies].sort((a, b) => scores[b] - scores[a] || a.localeCompare(b));
  });
</script>

<details bind:open>
  <summary>
    <span class="toggle"><Icon name="chart" size={22} /></span>
    <span class="period"><b>{t.analysisQuestion}</b> <span>{t.analysis}</span></span>
    <span class="dates">{date(days[base])} – {date(days[at])}</span>
    <span class="measure">{t.dispersion} <strong>{percent.format(spread.rms)}</strong></span>
    <span class="toggle"><Icon name="down" /></span>
  </summary>
  {#if open}
    <div class="measures">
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
      </section>
      <section aria-labelledby="volatility-title">
        <h2 id="volatility-title">{t.volatilityQuestion}</h2>
        {#if typeof sample === 'string'}
          <p>{t.discontinuity(date(sample))}</p>
        {:else}
          <p>{t.dailyCount(count)}. {values ? t.volatilityMeaning : t.insufficient}</p>
          {#if values}
            <table class="volatility">
              <caption class="sr">{t.volatilityTitle}</caption>
              <thead><tr><th scope="col">{t.rank}</th><th scope="col">{t.currency}</th><th scope="col" colspan="2">{t.volatility}</th></tr></thead>
              <tbody>
                {#each order as code (code)}
                  {@const value = values[code]}
                  <tr>
                    <td>{1 + currencies.filter(c => values![c] > value).length}</td>
                    <th scope="row" title={names.of(code)}><Flag {code} size={19}/>{code}</th>
                    <td class="bar" aria-hidden="true">
                      <svg viewBox="0 0 100 6" preserveAspectRatio="none">
                        <rect width={peak ? 100 * value / peak : 0} height="6" />
                      </svg>
                    </td>
                    <td>{percent.format(value)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {/if}
        {/if}
      </section>
    </div>
    <Correlations sample={correlations(series, days, base, at)} />
    <p class="note">{t.analysisNote}</p>
  {/if}
</details>

<style>
  details { border-block: 1px solid var(--hair); }
  summary, .measure { display: flex; align-items: center; gap: 6px 16px; }
  summary { cursor: pointer; padding: 19px 20px; }
  summary:hover { background: var(--tint); }
  summary::-webkit-details-marker { display: none; }
  .period, .measure, .dates { color: var(--muted); font-size: .84rem; }
  .period { display: grid; gap: 3px; margin-right: auto; }
  .measure { gap: 6px; }
  .dates { margin-right: 2vw; }
  b, strong { color: var(--ink); font-size: 1.06rem; font-weight: 800; }
  .toggle { display: flex; color: var(--violet); }
  .toggle:first-child { color: var(--rise); }
  details[open] .toggle:last-child { transform: rotate(180deg); }
  .measures { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr)); gap: 20px 32px; padding-top: 12px; }
  .note { max-width: 75ch; margin-bottom: 18px; }
  h2 { font-size: 1.1rem; }
  p, small { color: var(--muted); font-size: .86rem; line-height: 1.6; }
  p { margin-top: 8px; }
  table { margin-block: 12px; }
  th { white-space: normal; padding-left: 0; }
  small { display: block; font-weight: 500; }
  td { font-weight: 800; padding-right: 0; }
  .volatility :is(th, td) { padding-block: 6px; white-space: nowrap; }
  .volatility :is(th, td):first-child { color: var(--muted); width: 10%; text-align: left; font-size: .78rem; }
  .volatility th:nth-child(2) { text-align: left; }
  .volatility :global(th svg) { vertical-align: middle; margin-right: 7px; }
  .bar { width: 50%; padding-inline: 12px; }
  .bar svg { display: block; width: 100%; height: 6px; fill: var(--violet); background: var(--tint); }
  @media (max-width: 960px) {
    summary { display: grid; grid-template-columns: auto 1fr auto auto; }
    .dates { grid-column: 2; }
    .measure { grid-area: 1 / 3 / 3; }
    .toggle:last-child { grid-area: 1 / 4 / 3; }
  }
  @media (max-width: 680px) {
    summary { grid-template-columns: 1fr auto; padding: 16px 0; gap: 5px; }
    .toggle:first-child { display: none; }
    .toggle:last-child { grid-area: 1 / 2 / 4; }
    .dates, .measure { grid-area: auto / 1; }
  }
</style>
