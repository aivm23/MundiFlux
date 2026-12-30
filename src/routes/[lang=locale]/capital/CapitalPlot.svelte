<script lang="ts">
  import { scaleLinear } from 'd3-scale';
  import { ui } from '../../../lib/i18n.ts';

  let { points, at, inspect, choose }: {
    points: { month: string; net: number }[]; at: number;
    inspect: (i?: number) => void; choose: (i: number) => void;
  } = $props();
  const { month, locale } = $derived(ui());
  let width = $state(720);
  let height = $state(350);
  const left = 60;
  const bottom = $derived(height - 36);
  const step = $derived((width - left - 4) / points.length);
  const centre = (i: number) => left + (i + .5) * step;
  const bar = $derived(Math.min(54, step * .72));
  const y = $derived.by(() => {
    const values = points.map(p => p.net);
    const low = Math.min(0, ...values), high = Math.max(0, ...values);
    return scaleLinear([low, high || (low ? 0 : 1)], [bottom, 15]).nice(5);
  });
  const count = $derived(Math.min(points.length, Math.max(2, Math.floor((width - left) / 90))));
  const nearest = (e: PointerEvent) => Math.min(points.length - 1, Math.max(0, Math.floor((e.offsetX - left) / step)));
</script>

<div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
  <svg width="100%" height="100%" aria-hidden="true" role="presentation"
    onpointermove={e => inspect(nearest(e))} onpointerleave={() => inspect()} onpointercancel={() => inspect()}
    onpointerup={e => choose(nearest(e))}>
    <rect x={centre(at) - step / 2} y="6" width={step} height={bottom} rx="4" fill="var(--violet)" opacity=".09" />
    {#each y.ticks(5) as tick}
      <line x1={left} x2={width - 4} y1={y(tick)} y2={y(tick)} stroke={tick ? 'var(--hair)' : 'var(--axis)'} />
      <text x={left - 9} y={y(tick) + 4} text-anchor="end">{tick.toLocaleString(locale)}</text>
    {/each}
    {#each points as { net }, i}
      <rect x={centre(i) - bar / 2} width={bar} rx={Math.min(3, bar / 4)}
        y={y(Math.max(0, net))} height={Math.abs(y(net) - y(0))} fill={net < 0 ? 'var(--fall)' : 'var(--jade)'} />
    {/each}
    <circle cx={centre(at)} cy={y(points[at].net)} r="5" fill="var(--violet)" stroke="var(--surface)" stroke-width="2" />
    {#each Array(count) as _, i}
      {@const index = Math.round(i * (points.length - 1) / Math.max(1, count - 1))}
      <text x={Math.min(width - 38, centre(index))} y={height - 8} text-anchor="middle">{month(points[index].month)}</text>
    {/each}
  </svg>
</div>

<style>
  svg { cursor: crosshair; touch-action: pan-y; }
  svg > * { pointer-events: none; }
  text { fill: var(--muted); font-size: .75rem; font-weight: 650; }
</style>
