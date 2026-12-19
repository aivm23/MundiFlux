<script lang="ts">
  import { correlationWindows, type correlations, type CorrelationWindow } from '../../../lib/analysis.ts';
  import { currencies, type Currency } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Flag from '../../../lib/Flag.svelte';

  let { sample, size = $bindable() }: {
    sample: ReturnType<typeof correlations>; size: CorrelationWindow;
  } = $props();
  const { t, date, locale, names } = $derived(ui());
  const coefficient = $derived(new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
  }));
  let currency = $state<Currency>('EUR');
  const row = $derived(currencies.indexOf(currency));
  let full = $state(false);

  // Provide an explicit tab stop only when there are offscreen cells to reach.
  function focusWhenScrollable(region: HTMLElement) {
    function update() {
      region.tabIndex = region.scrollWidth > region.clientWidth || region.scrollHeight > region.clientHeight ? 0 : -1;
    }
    // Opening the matrix must not wait for the next resize notification.
    if (full) update();
    const resize = new ResizeObserver(update);
    resize.observe(region);
    return () => resize.disconnect();
  }

  function shade(rho: number) {
    const band = Math.round(Math.abs(rho) * 5);
    if (!band) return 'var(--tint)';
    return `color-mix(in srgb, var(${rho > 0 ? '--rise' : '--fall'}) ${band * 8}%, var(--surface))`;
  }
</script>

{#snippet cell(value: number | null)}
  {#if value === null}
    <span class="undefined"><span aria-hidden="true">—</span><span class="sr">{t.constantChanges}</span></span>
  {:else}
    <span class="value" style:background={shade(value)}>{coefficient.format(value).replace('-', '−')}</span>
  {/if}
{/snippet}

<section aria-labelledby="correlation-title">
  <div class="heading-row">
    <h2 id="correlation-title">{t.correlationQuestion}</h2>
    <div class="windows" role="group" aria-labelledby="sample-size">
      <span id="sample-size">{t.dailyChanges}</span>
      {#each correlationWindows as n}
        <button aria-pressed={size === n} onclick={() => size = n}>{n}</button>
      {/each}
    </div>
  </div>
  {#if 'missing' in sample}
    <p>{t.missingChanges(sample.missing, size)}</p>
  {:else if 'gap' in sample}
    <p>{t.correlationGap(date(sample.gap))}</p>
  {:else}
    {@const matrix = sample.matrix}
    <div class="window">
      <span>{t.periodUsed}: <b>{date(sample.start)} – {date(sample.end)}</b></span>
      <span>{t.correlationPeriod(size)}</span>
    </div>
    <p>{t.correlationScope} {size === 252 ? t.tradingYear : t.recentPeriod}</p>
    <p>{t.correlationMeaning}</p>
    <div class="scale" role="group" aria-label={t.scale}>
      −1 {#each [-5, -4, -3, -2, -1] as band}<i style:background={shade(band / 5)}></i>{/each}
      <span>0</span>
      {#each [1, 2, 3, 4, 5] as band}<i style:background={shade(band / 5)}></i>{/each} +1
    </div>
    <div class="controls">
      {#if !full}
        <select aria-label={t.correlationRow} bind:value={currency}>
          {#each currencies as code}<option value={code}>{code} · {names.of(code)}</option>{/each}
        </select>
      {/if}
      <button aria-expanded={full} onclick={() => full = !full}>{full ? t.byRow : t.matrix}</button>
    </div>
    {#if !full}
      <table class="single">
        <caption class="sr">{t.correlationsFor} {currency}</caption>
        <thead><tr><th scope="col">{t.currency}</th><th scope="col">{t.correlation} · {currency}</th></tr></thead>
        <tbody>
          {#each currencies as code, i}
            <tr><th scope="row"><Flag {code} size={18} />{code}</th><td>{@render cell(matrix[row][i])}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <div class="grid" class:full>
      <div class="scroll" role="region" aria-label={t.correlations} {@attach focusWhenScrollable}>
        <table>
          <caption class="sr">{t.correlations}</caption>
          <thead><tr><th scope="col">ρ</th>
            {#each currencies as code}<th scope="col" title={names.of(code)}>{code}</th>{/each}
          </tr></thead>
          <tbody>
            {#each currencies as code, i}
              <tr>
                <th scope="row" title={names.of(code)}>{code}</th>
                {#each matrix[i] as value}<td>{@render cell(value)}</td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <small>{t.swipe}</small>
    </div>
    {#if matrix.some((line, i) => line[i] === null)}<p>— {t.constantChanges}</p>{/if}
  {/if}
</section>

<style>
  section { container-type: inline-size; border-top: 1px solid var(--hair); margin-top: 16px; padding-block: 22px 12px; }
  h2 { font-size: 1.1rem; }
  .heading-row, .windows { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 16px; }
  .heading-row { justify-content: space-between; }
  .windows { column-gap: 4px; font-size: .84rem; font-weight: 700; }
  .windows span { color: var(--muted); margin-right: 6px; }
  .windows button { min-width: 46px; min-height: 44px; background: var(--tint); border-radius: 8px; }
  .windows button[aria-pressed=true] { background: var(--ink); color: var(--surface); }
  p, small, .window { color: var(--muted); font-size: .86rem; line-height: 1.6; margin-top: 8px; }
  p { max-width: 80ch; }
  .scale, .controls { display: flex; align-items: center; justify-content: space-between; }
  .window { display: flex; flex-wrap: wrap; gap: 4px 20px; font-weight: 650; }
  b { color: var(--ink); }
  .scale { margin: 16px 0 8px; gap: 3px; font-size: .8rem; font-weight: 800; }
  .scale i { flex: 1; height: 10px; border-radius: 2px; }
  .scale span { padding-inline: 5px; }
  .single, .controls, small { display: none; }
  .scroll { overflow: auto; max-height: 72vh; scroll-padding-left: 3rem; }
  table { border-collapse: separate; border-spacing: 0 3px; }
  th, td { padding: 0 1.5px; border: 0; font-weight: 750; }
  .grid table { table-layout: fixed; font-size: .79rem; }
  .grid th, .grid td { text-align: center; }
  .grid th { background: var(--surface); position: sticky; color: var(--muted); }
  .grid thead th { top: 0; height: 32px; z-index: 1; }
  .grid th:first-child { left: 0; width: 3rem; }
  .grid thead th:first-child { z-index: 2; }
  .value, .undefined { display: grid; place-items: center; height: 36px; border-radius: 5px; }
  .undefined { background: repeating-linear-gradient(135deg, var(--tint) 0 3px, var(--surface) 3px 7px); }
  @container (width < 22rem) {
    .windows { width: 100%; }
    .windows span { flex-basis: 100%; }
    .windows button { flex: 1; }
    .window b { display: block; }
  }
  @container (width < 44rem) {
    .controls { display: flex; gap: 8px; flex-wrap: wrap; margin-block: 10px; }
    .controls button { min-height: 44px; font-size: .87rem; color: var(--violet); }
    select { min-height: 44px; max-width: 100%; padding: 0 8px; border: 1px solid var(--hair); border-radius: 7px; background: var(--raised); font-size: .88rem; }
    .single { display: table; }
    .single th { padding: 6px 0; }
    .single :global(svg) { vertical-align: middle; margin-right: 8px; }
    .single td { width: 54%; }
    .grid:not(.full) { display: none; }
    .scroll { scroll-snap-type: x mandatory; }
    .grid table { width: calc(3rem + (100% - 3rem) * 11 / var(--visible, 4)); }
    .grid td { scroll-snap-align: none start; }
    small { display: block; }
  }
  @container (26rem <= width < 35rem) { .grid { --visible: 6; } }
  @container (35rem <= width < 44rem) { .grid { --visible: 9; } }
</style>
