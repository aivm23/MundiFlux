<script lang="ts">
  import { scaleLinear } from 'd3-scale';
  import { line } from 'd3-shape';
  import { ui } from '../../../lib/i18n.ts';
  import { monthNumber, type euroPortfolioHistory } from '../../../lib/euroPortfolio.ts';

  type Points = NonNullable<ReturnType<typeof euroPortfolioHistory>>['points'];
  type Reading = NonNullable<Points[number]['reading']>;
  const measures = [
    { key: 'assets', field: 'assetsTenths' },
    { key: 'liabilities', field: 'liabilitiesTenths' },
    { key: 'net', field: 'netTenths' }
  ] as const;
  let { points, labels, periodLabel, amount }: {
    points: Points;
    labels: Record<typeof measures[number]['key'] | 'units', string>;
    periodLabel: string;
    amount: (tenths: number) => string;
  } = $props();

  const id = $props.id();
  const { lang, locale, month } = $derived(ui());
  const title = $derived(lang === 'es' ? 'Evolución de la cartera' : 'Portfolio history');
  const axisNumber = $derived(new Intl.NumberFormat(locale));
  const serial = (iso: string) => monthNumber(iso) - 1;
  const runs = $derived.by(() => {
    const runs: Reading[][] = [];
    for (const { reading } of points) {
      if (!reading) continue;
      const run = runs.at(-1);
      const previous = run?.at(-1);
      // Unavailable windows and absent months both interrupt a line.
      if (run && previous && serial(reading.end) - serial(previous.end) === 1) run.push(reading);
      else runs.push([reading]);
    }
    return runs;
  });
  const readings = $derived(runs.flat());
  const first = $derived(readings[0]);
  const last = $derived(readings.at(-1)!);
  const span = $derived(serial(last.end) - serial(first.end));
  const middleDate = $derived.by(() => {
    const centre = serial(first.end) + Math.round(span / 2);
    return `${Math.floor(centre / 12)}-${String(centre % 12 + 1).padStart(2, '0')}`;
  });
  const x = (iso: string) => span ? 100 * (serial(iso) - serial(first.end)) / span : 50;
  const y = $derived.by(() => {
    const values = readings.flatMap(({ total }) => measures.map(({ field }) => total[field] / 10));
    const low = Math.min(0, ...values), high = Math.max(0, ...values);
    return scaleLinear([low, high || (low ? 0 : 1)], [100, 0]).nice(4);
  });
  const ticks = $derived(y.ticks(4));
  const series = $derived(measures.map(({ key, field }) => {
    const ordinate = (reading: Reading) => y(reading.total[field] / 10);
    const path = line<Reading>().x(reading => x(reading.end)).y(ordinate);
    const segments = runs.map(run => run.length > 1
      ? { d: path(run), isolated: false }
      : { d: `M${x(run[0].end)},${ordinate(run[0])}h0.01`, isolated: true });
    return { key, segments };
  }));
  const textTotals = (reading: Reading) => measures.map(({ key, field }) => `${labels[key]}: ${amount(reading.total[field])}`).join('; ');
  const count = $derived(axisNumber.format(readings.length));
  const range = $derived(span ? `${month(first.end)} – ${month(last.end)}` : month(last.end));
</script>

<figure aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}>
  <figcaption>
    <h3 id={`${id}-title`}>{title}</h3>
    <span>{periodLabel} · {labels.units}</span>
  </figcaption>
  <p id={`${id}-description`} class="sr">
    {#if lang === 'es'}
      {periodLabel}. {count} {span ? 'cierres' : 'cierre'}: {range}. {labels.units}.
      {#if span}Primer cierre: {textTotals(first)}.{' '}{/if}Último cierre: {textTotals(last)}.
      Elige un mes de cierre para consultar sus cifras en la tabla.
    {:else}
      {periodLabel}. {count} {span ? 'closes' : 'close'}: {range}. {labels.units}.
      {#if span}First close: {textTotals(first)}.{' '}{/if}Last close: {textTotals(last)}.
      Choose an ending month to read its figures in the table.
    {/if}
  </p>

  <ul aria-label="Series">
    {#each measures as { key } (key)}
      <li>
        <svg viewBox="0 0 32 8" aria-hidden="true"><path class={key} d="M2 4H30" /></svg>
        {labels[key]}
      </li>
    {/each}
  </ul>
  <div class="chart" aria-hidden="true">
    <div class="scale">
      {#each ticks as tick (tick)}
        <span style:top={`${y(tick)}%`}>{axisNumber.format(tick).replace('-', '−')}</span>
      {/each}
    </div>
    <svg class="portfolio-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
      {#each ticks as tick (tick)}
        <line x1="0" x2="100" y1={y(tick)} y2={y(tick)} class:zero={tick === 0} />
      {/each}
      {#each series as { key, segments } (key)}
        {#each segments as { d, isolated }}
          <path class={[key, { isolated }]} {d} />
        {/each}
      {/each}
    </svg>
    <div class="dates" class:single={!span}>
      <time datetime={first.end}>{month(first.end)}</time>
      {#if span >= 24}<time class="middle" datetime={middleDate}>{month(middleDate)}</time>{/if}
      {#if span}<time datetime={last.end}>{month(last.end)}</time>{/if}
    </div>
  </div>
</figure>

<style>
  figure { margin: 0; padding-block: 12px; border-block: 1px solid var(--hair); }
  figcaption {
    display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between;
    gap: 2px 12px; color: var(--muted); font-size: .82rem;
  }
  h3 { margin: 0; color: var(--ink); font-size: .98rem; }
  ul { display: flex; flex-wrap: wrap; gap: 4px 16px; list-style: none; padding: 0; margin: 8px 0 14px; }
  li { display: flex; align-items: center; gap: 5px; min-inline-size: 0; font-size: .82rem; font-weight: 700; }
  li svg { inline-size: 28px; flex: 0 0 28px; }
  .chart {
    display: grid; grid-template-columns: auto minmax(0, 1fr);
    gap: .65rem 8px; padding: .55rem 3px 0 0; color: var(--muted);
    font-size: .74rem; font-weight: 650; font-variant-numeric: tabular-nums;
  }
  .scale { display: grid; text-align: right; }
  .scale span { grid-area: 1 / 1; align-self: start; position: relative; transform: translateY(-50%); }
  .portfolio-lines { display: block; width: 100%; height: clamp(9rem, 28vw, 14rem); overflow: visible; }
  line, path { vector-effect: non-scaling-stroke; }
  line { stroke: var(--hair); }
  .zero { stroke: var(--axis); }
  path { fill: none; stroke: currentColor; stroke-width: 1.6px; }
  .assets { color: var(--violet); stroke-dasharray: 5 3; }
  .liabilities { color: var(--jade); stroke-width: 2.2px; }
  .net { color: var(--ink); stroke-dasharray: 1 3; stroke-linecap: round; }
  .isolated { stroke-dasharray: none; stroke-width: 5px; stroke-linecap: round; }
  .dates { grid-column: 2; display: flex; justify-content: space-between; gap: 5px; }
  .dates time:last-child { text-align: right; }
  .dates.single { justify-content: center; }
  .middle { display: none; }
  @container (width >= 24rem) {
    .dates:has(.middle) { display: grid; grid-template-columns: 1fr auto 1fr; }
    .middle { display: block; text-align: center; }
  }
</style>
