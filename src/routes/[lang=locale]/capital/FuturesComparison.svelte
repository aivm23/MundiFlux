<script lang="ts">
  import type { netPositions } from '../../../lib/currencyFutures.ts';
  import { ui } from '../../../lib/i18n.ts';

  type Positions = ReturnType<typeof netPositions>;
  let { positions, groups, groupLabel, formatShare }: {
    positions: Positions;
    groups: Record<Positions['rows'][number]['key'], string>;
    groupLabel: string;
    formatShare: (share: number | null) => string;
  } = $props();
  const id = $props.id();
  const { lang, locale, date, t } = $derived(ui());
  const { earlier, later, rows } = $derived(positions);
  const copy = $derived(lang === 'es' ? {
    comparison: 'Comparación de posiciones netas',
    denominator: 'El porcentaje mide el neto respecto al interés abierto del contrato en cada fecha.',
    units: 'El cambio se calcula del primer corte al último y se expresa en contratos y puntos porcentuales (pp). No representa compras ni ventas.',
    gap: '— indica que no se puede calcular el porcentaje o su cambio porque el interés abierto es cero.'
  } : {
    comparison: 'Net position comparison',
    denominator: 'The percentage shows the net position as a share of open interest for this contract on each date.',
    units: 'Change runs from the earlier report to the later one, in contracts and percentage points (pp). It does not measure purchases or sales.',
    gap: '— means the percentage or its change cannot be calculated because open interest is zero.'
  });
  const signed = $derived(new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }));
  const precision = { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' } as const;
  const points = $derived(new Intl.NumberFormat(locale, precision));
  const format = (formatter: Intl.NumberFormat, value: number) => formatter.format(value).replace('-', '−');
</script>

{#if later}
  <section aria-labelledby={id}>
    <h3 id={id}>{copy.comparison}</h3>
    <p>{copy.denominator}</p>
    <p>{copy.units}</p>
    <table aria-labelledby={id}>
      <thead>
        <tr>
          <th scope="col">{groupLabel}</th>
          <th scope="col"><time datetime={earlier.date}>{date(earlier.date)}</time></th>
          <th scope="col"><time datetime={later.date}>{date(later.date)}</time></th>
          <th scope="col">{t.change}</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as { key, start, end, change } (key)}
          <tr>
            <th scope="row">{groups[key]}</th>
            <td data-reading-label={date(earlier.date)}>
              <span><strong>{format(signed, start.net)}</strong> <span class="ratio">{formatShare(start.share)}</span></span>
            </td>
            <td data-reading-label={date(later.date)}>
              <span><strong>{format(signed, end!.net)}</strong> <span class="ratio">{formatShare(end!.share)}</span></span>
            </td>
            <td data-reading-label={t.change} class="delta">
              <span><strong>{format(signed, change!.net)}</strong> <span class="ratio">{change!.percentagePoints === null ? '—' : `${format(points, change!.percentagePoints)} pp`}</span></span>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if earlier.openInterest === 0 || later.openInterest === 0}
      <p>{copy.gap}</p>
    {/if}
  </section>
{/if}

<style>
  section { margin-block-start: 20px; }
  h3 { margin: 0; font-size: 1rem; }
  p { color: var(--muted); font-size: .88rem; margin: 6px 0; max-width: 76ch; }
  table { margin: 10px 0 0; font-size: .89rem; line-height: 1.35; table-layout: fixed; }
  thead { background: var(--tint); }
  th, td { padding: 6px; }
  th { vertical-align: top; }
  .ratio { display: block; color: var(--muted); }
  .delta { border-inline-start: 1px solid var(--hair); }
  @container (width < 21rem) {
    tbody td { grid-template-columns: minmax(0, 1fr) auto; }
    .delta { border-inline-start: 0; }
  }
</style>
