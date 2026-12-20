<script lang="ts">
  import { line, area } from 'd3-shape';
  import { scaleLinear } from 'd3-scale';
  import type { Currency } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';

  const { date, locale } = $derived(ui());

  type Point = Record<Currency, number>;
  let { series, from, to, days, base, at, highlight, frame, inspect, commit }: {
    series: Point[]; from: Currency; to: Currency; days: string[]; base: number; at: number;
    highlight?: Currency; frame: number | null; inspect: (at: number | null) => void; commit: (at: number) => void;
  } = $props();
  const id = $props.id();
  let width = $state(720);
  let height = $state(350);
  const right = $derived(width - 14);
  const bottom = $derived(height - 34);
  const extra = $derived(highlight !== from && highlight !== to ? highlight : undefined);
  // Only the time axis looks ahead. Hovering a paused chart must not change either scale.
  const drawn = $derived(frame === null ? series : series.slice(0, frame - base + 1));
  const steps = $derived(drawn.length - 1);
  const horizon = $derived(Math.min(series.length - 1, steps + Math.max(2, Math.ceil(steps / 10))));
  const x = $derived(scaleLinear([0, horizon], [40, right]));
  const y = $derived.by(() => {
    const q = drawn.flatMap(d => extra ? [d[from], d[to], d[extra]] : [d[from], d[to]]);
    const low = Math.min(...q), high = Math.max(...q);
    const margin = Math.max(0.01, (high - low) * 0.08);
    return scaleLinear([low - margin, high + margin], [bottom, 25]);
  });
  const ticks = $derived(steps === 0 ? [] : y.ticks(6));
  const labels = $derived.by(() => {
    const maxTicks = Math.min(Math.max(3, Math.floor(width / 102)), horizon + 1);
    const years = Number(days[base + horizon].slice(0, 4)) - Number(days[base].slice(0, 4));
    const count = years >= 5 && years <= 10 && maxTicks > 5 ? 6 : maxTicks;
    const marks = Array.from({ length: count }, (_, i) => Math.round(horizon * i / (count - 1)));
    const canShorten = (length: number) => frame === null ||
      new Set(marks.map(n => days[base + n].slice(0, length))).size === count;
    const opts: Intl.DateTimeFormatOptions = horizon >= 700 && canShorten(4) ? { year: 'numeric' }
      : horizon >= 60 && canShorten(7) ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' };
    const formatter = new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' });
    return marks.map(n => ({ x: x(n), text: formatter.format(new Date(days[base + n])) }));
  });
  function paths(c: Currency) {
    const px = (_: Point, i: number) => x(i);
    const py = (d: Point) => y(d[c]);
    return {
      stroke: line<Point>().x(px).y(py)(drawn),
      fill: area<Point>().x(px).y0(bottom).y1(py)(drawn)
    };
  }
  const a = $derived(paths(from));
  const b = $derived(paths(to));
  const cursor = $derived(x(at - base));
  const clip = $derived(frame !== null ? `url(#${id}-played)` : undefined);
  const tag = $derived(Math.min(width - 60, Math.max(60, cursor)));
  const nearest = (e: PointerEvent) => base + Math.round(x.copy().clamp(true).invert(e.offsetX));
</script>

<div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
  <svg width="100%" height="100%" aria-hidden="true" role="presentation"
    onpointermove={e => inspect(nearest(e))} onpointerleave={() => inspect(null)}
    onpointerup={e => commit(nearest(e))} onpointercancel={() => inspect(null)}>
    <defs>
      {#if frame !== null}
        <clipPath id="{id}-played"><rect x={x(0)} width={x(steps) - x(0)} height={height} /></clipPath>
      {/if}
      <linearGradient id="{id}-primary" x2="0" y2="1">
        <stop stop-color="var(--jade)" stop-opacity=".19"/>
        <stop offset="1" stop-color="var(--jade)" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="{id}-secondary" x2="0" y2="1">
        <stop stop-color="var(--violet)" stop-opacity=".13"/>
        <stop offset="1" stop-color="var(--violet)" stop-opacity="0"/>
      </linearGradient>
    </defs>
    {#each ticks as value}
      {#if Math.abs(y(value) - y(100)) > 18}
        <line x1="40" x2={right} y1={y(value)} y2={y(value)} stroke="var(--hair)" />
        <text x="0" y={y(value)+4}>{value.toLocaleString(locale)}</text>
      {/if}
    {/each}
    {#each labels as label, i}
      <text x={label.x} y={height-8} text-anchor={i === 0 ? 'start' : i === labels.length-1 ? 'end' : 'middle'}>{label.text}</text>
    {/each}
    <g clip-path={clip}>
      <path d={a.fill} fill="url(#{id}-primary)"/>
      <path d={b.fill} fill="url(#{id}-secondary)"/>
    </g>
    <line x1="40" x2={right} y1={y(100)} y2={y(100)} stroke="var(--axis)" stroke-dasharray="4 4"/>
    <text x="0" y={y(100)+4} font-weight="800">100</text>
    <g clip-path={clip}>
      {#if extra}<path d={paths(extra).stroke} fill="none" stroke="var(--muted)" stroke-width="1.6"/>{/if}
      <path d={b.stroke} fill="none" stroke="var(--violet)" stroke-width="2.2" stroke-dasharray="7 2.8"/>
      <path d={a.stroke} fill="none" stroke="var(--jade)" stroke-width="2.5"/>
    </g>
    <line x1={cursor} x2={cursor} y1="23" y2={bottom} stroke="var(--axis)" stroke-dasharray="3 3"/>
    <circle cx={cursor} cy={y(series[at-base][from])} r="5.5" fill="var(--jade)" stroke="var(--surface)" stroke-width="2" />
    <rect x={cursor-4.5} y={y(series[at-base][to])-4.5} width="9" height="9" fill="var(--violet)" stroke="var(--surface)" stroke-width="2"/>
    <rect x={tag-54} y="0" width="108" height="24" rx="6" fill="var(--ink)"/>
    <text x={tag} y="16" text-anchor="middle" class="cursor-date">{date(days[at])}</text>
  </svg>
</div>

<style>
  svg { cursor: crosshair; touch-action: pan-y; }
  svg :global(*) { pointer-events: none; stroke-linejoin: round; }
  text { fill: var(--muted); font-size: 12px; font-weight: 550; }
  .cursor-date { fill: var(--surface); font-weight: 700; }
</style>
