<script lang="ts">
  import { scaleLinear } from 'd3-scale';
  import { ui } from '../../../lib/i18n.ts';
  import { maturityMonths, treasuryYieldDomainBp } from '../../../lib/treasury.ts';

  type Series = readonly (number | null)[];
  let { bp, comparisonBp, realBp, comparisonRealBp, at, inspect, choose }: {
    bp: number[]; comparisonBp?: number[]; realBp?: Series; comparisonRealBp?: Series;
    at: number; inspect: (i?: number) => void; choose: (i: number) => void;
  } = $props();
  const { t, locale, index } = $derived(ui());
  let width = $state(720);
  let height = $state(350);
  // The text can grow independently of the plot, including after hydration.
  let terms = $state<DOMRectReadOnly>();
  let rates = $state<DOMRectReadOnly>();
  const labelHeight = $derived(terms?.height ?? 17);
  const left = $derived(Math.max(46, Math.ceil(rates?.width ?? 0) + 12));
  const right = $derived(width - Math.max(20, labelHeight));
  const top = $derived(Math.max(12, labelHeight / 2 + 3));
  const bottom = $derived(height - Math.max(34, labelHeight * 1.75));
  const last = maturityMonths.length - 1;
  const x = $derived(scaleLinear([0, last], [left, right]).clamp(true));
  // Keep both series on the same scale when stepping through sessions.
  const y = $derived(scaleLinear(treasuryYieldDomainBp, [bottom, top]).nice(6));
  const allTicks = $derived(y.ticks(6));
  const ticks = $derived((bottom - top) / (allTicks.length - 1) < labelHeight + 3 ? y.ticks(3) : allTicks);
  const count = $derived(Math.min(last + 1, Math.max(2, Math.floor((right - left) / Math.max(40, labelHeight * 2.2)) + 1)));
  const nearest = (event: PointerEvent) => Math.round(x.invert(event.offsetX));
  const points = (values: number[]) => values.map((value, i) => `${x(i)},${y(value)}`).join(' ');
  const realPath = (values: Series) => values.map((value, i) => value === null ? '' :
    `${i === 0 || values[i - 1] === null ? 'M' : 'L'}${x(i)},${y(value)}`).join(' ');
</script>

{#snippet realYield(values: Series, compared: boolean)}
  {@const color = compared ? 'var(--violet)' : 'var(--jade)'}
  <g class="real-yields" stroke={color}>
    <path d={realPath(values)} fill="none" stroke-width="2" stroke-dasharray={compared ? '7 5' : undefined} />
    {#each values as value, i}
      {#if value !== null}
        {@const r = (i === at ? 6 : 4) + (compared ? 2 : 0)}
        <polygon points={`0,${-r} ${r},0 0,${r} ${-r},0`} transform={`translate(${x(i)} ${y(value)})`}
          fill={compared ? 'none' : color} stroke-width={compared ? 2 : 0} />
      {/if}
    {/each}
  </g>
{/snippet}

<div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
  <svg width="100%" height="100%" aria-hidden="true" role="presentation"
    onpointermove={e => inspect(nearest(e))} onpointerleave={() => inspect()} onpointercancel={() => inspect()}
    onpointerup={e => choose(nearest(e))}>
    {#each ticks as tick}
      <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--hair)" />
    {/each}
    <g bind:contentRect={rates} text-anchor="end" dominant-baseline="central">
      {#each ticks as tick}
        <text x={left - 10} y={y(tick)}>{index(tick / 100)}</text>
      {/each}
    </g>
    <line x1={x(at)} x2={x(at)} y1="5" y2={bottom} stroke="var(--violet)" />
    <polyline points={points(bp)} fill="none" stroke="var(--jade)" stroke-width="3" stroke-linejoin="round" />
    {#if comparisonBp}
      <polyline points={points(comparisonBp)} fill="none" stroke="var(--violet)" stroke-width="3"
        stroke-dasharray="7 5" stroke-linejoin="round" />
    {/if}
    {#each bp as value, i}
      <circle cx={x(i)} cy={y(value)} r={i === at ? 6 : 4} fill={i === at ? 'var(--violet)' : 'var(--jade)'}
        stroke="var(--surface)" stroke-width="2" />
    {/each}
    {#if realBp}{@render realYield(realBp, false)}{/if}
    {#if comparisonRealBp}{@render realYield(comparisonRealBp, true)}{/if}
    <g bind:contentRect={terms} text-anchor="middle" dominant-baseline="central">
      {#each Array(count) as _, tick}
        {@const i = Math.round(tick * last / (count - 1))}
        {@const months = maturityMonths[i]}
        <text x={x(i)} y={height - labelHeight / 2 - 3}>
          {months < 12 ? `${months.toLocaleString(locale)}m` : `${months / 12}${t.liquidity.yearSymbol}`}
        </text>
      {/each}
    </g>
  </svg>
</div>

<style>
  svg { cursor: crosshair; touch-action: pan-y; }
  svg > * { pointer-events: none; }
  text { fill: var(--muted); font-size: .75rem; font-weight: 650; }
</style>
