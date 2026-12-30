<script lang="ts">
  import { ui } from '../../../lib/i18n.ts';
  import type { Instrument, monthly } from '../../../lib/tic.ts';
  import ObservationSelect from '../ObservationSelect.svelte';

  type Month = ReturnType<typeof monthly>;
  let { series, current, instrument, counterparty, amount, signed }: {
    series: readonly Month[]; current: Month; instrument: Instrument | 'total'; counterparty: string;
    amount: (value: number) => string; signed: (value: number) => string;
  } = $props();
  const { t, month } = $derived(ui());
  const copy = $derived(t.capital);
  const heading = $props.id();
  const measures = ['purchases', 'sales', 'net'] as const;
  let comparisonMonth = $state('');
  const dates = $derived(series.map(row => row.month));
  const compared = $derived(series.find(row => row.month === comparisonMonth));

  $effect(() => {
    if (comparisonMonth && !compared) comparisonMonth = '';
  });
</script>

<section class="comparison" aria-labelledby={heading}>
  <h2 id={heading}>{copy.comparison}</h2>
  <div class="comparison-picker">
    <ObservationSelect label={copy.comparisonMonth} bind:value={comparisonMonth} {dates} monthly
      empty={{ label: t.liquidity.noComparison, clear: t.liquidity.removeComparison }} />
  </div>
  {#if compared}
    {@const [earlier, later] = current.month <= compared.month ? [current, compared] : [compared, current]}
    {@const earlierLabel = month(earlier.month)}
    {@const laterLabel = month(later.month)}
    <p class="help context"><strong>{counterparty}</strong> · {copy.names[instrument]} · {copy.units}</p>
    <div class="figure-head" aria-hidden="true">
      <time datetime={earlier.month}>{earlierLabel}</time>
      <time datetime={later.month}>{laterLabel}</time>
      <span>{t.change}</span>
    </div>
    <dl>
      {#each measures as key}
        {@const first = earlier[instrument][key]}
        {@const second = later[instrument][key]}
        {@const format = key === 'net' ? signed : amount}
        <div class="figure-row" data-trade={key}>
          <dt>{copy[key]}</dt>
          <dd><span class="value-label">{earlierLabel}</span> <b data-value="earlier">{format(first)}</b></dd>
          <dd><span class="value-label">{laterLabel}</span> <b data-value="later">{format(second)}</b></dd>
          <dd><span class="value-label">{t.change}</span> <b data-value="change">{signed(second - first)}</b></dd>
        </div>
      {/each}
    </dl>
    <p class="help">{copy.deltaRule}</p>
  {/if}
</section>

<style>
  .comparison { container-type: inline-size; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--hair); }
  h2 { font-size: 1.12rem; }
  .comparison-picker { display: flex; margin-top: 10px; }
  .context { margin-top: 16px; overflow-wrap: anywhere; }
  .figure-head { display: none; margin-top: 8px; }
  dl { margin: 0; }
  .figure-row { padding-block: 6px; border-bottom: 1px solid var(--hair); }
  dt { font-weight: 750; }
  dd { display: flex; justify-content: space-between; gap: 8px; margin: 0; }
  .value-label, .figure-head { color: var(--muted); font-size: .84rem; font-weight: 650; }
  b { text-align: end; }
  [data-value='change'] { font-weight: 800; }
  @container (width < 14rem) {
    dd { display: grid; gap: 0; margin-top: .25rem; }
  }
  @container (width >= 30rem) {
    .figure-head, .figure-row {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: baseline; gap: 8px;
    }
    .figure-head { text-align: end; }
    .figure-head time:first-child { grid-column: 2; }
    dd { display: block; text-align: end; }
    .value-label { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap; }
  }
</style>
