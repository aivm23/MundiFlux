<script lang="ts">
  import { ui } from '../../../lib/i18n.ts';
  import SourceDetails from '../SourceDetails.svelte';
  import ObservationSelect from '../ObservationSelect.svelte';
  import ValueSelect from '../ValueSelect.svelte';
  import PortfolioHistory from './PortfolioHistory.svelte';
  import '../reading-reflow.css';
  import {
    euroPortfolioAccessed, euroPortfolioHistory, euroPortfolioMonths, euroPortfolioPeriod,
    euroPortfolioSource, portfolioInstruments, type PortfolioPeriod
  } from '../../../lib/euroPortfolio.ts';

  const labels = {
    es: {
      intro: 'Compara los flujos de inversión de cartera de la eurozona en el exterior (activos) y del exterior en la eurozona (pasivos).',
      ending: 'Mes de cierre', period: 'Periodo', monthly: 'Mensual', yearly: 'Últimos 12 meses',
      instrument: 'Instrumento', assets: 'Activos', liabilities: 'Pasivos', net: 'Saldo neto',
      total: 'Total', equity: 'Renta variable y fondos', debt: 'Deuda', units: 'Millones de euros',
      incomplete: (firstYear: string) => `Aún no hay 12 meses de datos. Prueba a partir de ${firstYear} o cambia a Mensual.`,
      gap: 'No hay 12 meses consecutivos de datos para este cierre. Elige otro mes o cambia a Mensual.',
      comparison: 'Variación interanual',
      compareMonth: 'Frente al mismo mes del año anterior.',
      compareYear: 'Frente a los doce meses anteriores a este periodo.',
      foreign: 'Los pasivos miden las transacciones netas de no residentes en la eurozona.',
      noComparison: 'No hay un periodo comparable un año antes.',
      turn: 'Último giro observado del saldo', peak: 'Máximo local', trough: 'Mínimo local',
      at: 'en', confirmed: 'confirmado con el cierre de', noTurn: 'Aún no hay un giro confirmado.',
      turnMeaning: 'El saldo cambia de dirección entre tres cierres consecutivos. Describe lo observado, no es una previsión.',
      source: 'BCE vía Eurostat (bop_eu6_m)', coverageLabel: 'Cobertura de la cartera',
      scope: 'Eurozona de 21 países (EA21, composición fija) frente al resto del mundo (EXT_EA21). Todos los sectores, sin ajuste estacional ni de calendario.',
      method: 'Saldo neto = activos − pasivos. MundiFlux calcula el saldo y suma cada serie publicada para los acumulados. Por redondeo, el desglose puede no sumar el total.',
      coverage: (months: number) => `Transacciones mensuales, ${months} meses.`,
      accessed: 'Consultado en Eurostat:',
      revisions: 'La consulta no indica cuándo se publicaron los datos. La fuente puede revisarlos.',
      reuse: 'Comprueba las condiciones de Eurostat y del BCE antes de distribuir o monetizar estos datos.',
      terms: 'Condiciones de Eurostat', escbTerms: 'Política de reutilización del SEBC'
    },
    en: {
      intro: 'Compare euro area portfolio investment abroad (assets) with foreign portfolio investment in the euro area (liabilities).',
      ending: 'Ending month', period: 'Period', monthly: 'Monthly', yearly: 'Last 12 months',
      instrument: 'Instrument', assets: 'Assets', liabilities: 'Liabilities', net: 'Net balance',
      total: 'Total', equity: 'Equity and fund shares', debt: 'Debt', units: 'EUR millions',
      incomplete: (firstYear: string) => `12 months of observations are not yet available. Try ${firstYear} or later, or switch to Monthly.`,
      gap: '12 consecutive months of observations are not available for this close. Choose another month or switch to Monthly.',
      comparison: 'Year-over-year change',
      compareMonth: 'Compared with the same month a year earlier.',
      compareYear: 'Compared with the 12 months before this period.',
      foreign: 'Liabilities measure net transactions by non-residents in the euro area.',
      noComparison: 'No comparable period a year earlier.',
      turn: 'Latest observed turn in the net balance', peak: 'Local peak', trough: 'Local trough',
      at: 'in', confirmed: 'confirmed at the close of', noTurn: 'No turn has been confirmed yet.',
      turnMeaning: 'The net balance changes direction across three consecutive closes. This is an observation, not a forecast.',
      source: 'ECB via Eurostat (bop_eu6_m)', coverageLabel: 'Portfolio coverage',
      scope: '21-country euro area (EA21, fixed composition) versus the rest of the world (EXT_EA21). All sectors, not seasonally or calendar adjusted.',
      method: 'Net balance = assets − liabilities. MundiFlux calculates the balance and sums each published series for the trailing totals. Components may not add to the total due to rounding.',
      coverage: (months: number) => `Monthly transactions, ${months} months.`,
      accessed: 'Accessed via Eurostat:',
      revisions: 'Access does not indicate when the data were released. The source may revise these figures.',
      reuse: 'Check Eurostat and ECB terms before distributing or monetising these data.',
      terms: 'Eurostat terms', escbTerms: 'ESCB reuse policy'
    }
  };

  const { lang, t, locale, date, month } = $derived(ui());
  const copy = $derived(labels[lang]);
  const first = euroPortfolioMonths[0];
  const latest = euroPortfolioMonths.at(-1)!;
  const firstYear = euroPortfolioMonths.find(iso => euroPortfolioPeriod(iso, 'year') !== null);
  const id = $props.id();
  let selected = $state(latest);
  let period = $state<PortfolioPeriod>('month');
  const history = $derived(euroPortfolioHistory(selected, period)!);
  const close = $derived(history.points.at(-1)!);
  const reading = $derived(close.reading);
  const difference = $derived(close.priorYearDifference);
  const turn = $derived(history.latestTurn);
  const format = $derived(new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: 'always', signDisplay: 'exceptZero'
  }));
  const amount = (tenths: number) => format.format(tenths / 10).replace('-', '−');
</script>

<div class="portfolio reading-reflow reading-comparison">
  <p class="intro">{copy.intro}</p>
  <div class="controls">
    <ObservationSelect label={copy.ending} monthly bind:value={selected} dates={euroPortfolioMonths} />
    <label>
      {copy.period}
      <ValueSelect label={copy.period} bind:value={period} options={['month', 'year']}
        format={key => key === 'month' ? copy.monthly : copy.yearly} />
    </label>
  </div>

  {#if reading}
    <section class="comparison" aria-labelledby={`${id}-comparison`}>
      <h3 id={`${id}-comparison`}>{copy.comparison}</h3>
      {#if difference}
        <p>{period === 'month' ? copy.compareMonth : copy.compareYear} {copy.units}.</p>
        <p>{copy.foreign}</p>
        <dl class="foreign">
          <div class="change-row lead"><dt>{copy.liabilities}</dt><dd>{amount(difference.total.liabilitiesTenths)}</dd></div>
          {#each (['debt', 'equity'] as const) as item (item)}
            <div class="change-row breakdown"><dt>{copy[item]}</dt><dd>{amount(difference[item].liabilitiesTenths)}</dd></div>
          {/each}
        </dl>
        <dl>
          <div class="change-row"><dt>{copy.assets}</dt><dd>{amount(difference.total.assetsTenths)}</dd></div>
          <div class="change-row"><dt>{copy.net}</dt><dd>{amount(difference.total.netTenths)}</dd></div>
        </dl>
      {:else}
        <p>{copy.noComparison}</p>
      {/if}
    </section>

    <PortfolioHistory points={history.points} labels={copy}
      periodLabel={period === 'month' ? copy.monthly : copy.yearly} {amount} />
    <section class="turn" aria-labelledby={`${id}-turn`}>
      <h3 id={`${id}-turn`}>{copy.turn}</h3>
      <p>
        {#if turn}
          <strong>{copy[turn.kind]} {copy.at} <time datetime={turn.month}>{month(turn.month)}</time></strong>,
          {copy.confirmed} <time datetime={turn.confirmedAt}>{month(turn.confirmedAt)}</time>.
        {:else}
          {copy.noTurn}
        {/if}
        {copy.turnMeaning}
      </p>
    </section>

    <table>
      <caption>
        <span class="interval" aria-live="polite">
          {reading.start === reading.end ? month(reading.end) : `${month(reading.start)} – ${month(reading.end)}`}
        </span>
        <span>{copy.units}</span>
      </caption>
      <thead>
        <tr>
          <th scope="col">{copy.instrument}</th>
          <th scope="col" class="assets">{copy.assets}</th>
          <th scope="col" class="liabilities">{copy.liabilities}</th>
          <th scope="col" class="balance">{copy.net}</th>
        </tr>
      </thead>
      <tbody>
        {#each portfolioInstruments as item (item)}
          {@const flow = reading[item]}
          <tr class:total={item === 'total'}>
            <th scope="row">{copy[item]}</th>
            <td data-reading-label={copy.assets}>{amount(flow.assetsTenths)}</td>
            <td data-reading-label={copy.liabilities}>{amount(flow.liabilitiesTenths)}</td>
            <td data-reading-label={copy.net} class="balance" class:negative={flow.netTenths < 0} class:positive={flow.netTenths > 0}>{amount(flow.netTenths)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="unavailable" role="status">
      {month(selected)}: {firstYear && selected < firstYear ? copy.incomplete(month(firstYear)) : copy.gap}
    </p>
  {/if}

  <p class="method">{copy.method}</p>
  <p class="source">{t.source}: <a href={euroPortfolioSource}>{copy.source}</a>.</p>
  <SourceDetails>
    <p>{copy.coverageLabel}: <time datetime={first}>{month(first)}</time> – <time datetime={latest}>{month(latest)}</time>.
      {copy.coverage(euroPortfolioMonths.length)} {copy.scope}</p>
    <p><strong>{copy.accessed}</strong> <time datetime={euroPortfolioAccessed}>{date(euroPortfolioAccessed)}</time>.
      {copy.revisions}</p>
    <p>{copy.reuse} <a href="https://ec.europa.eu/eurostat/help/copyright-notice">{copy.terms}</a> ·
      <a href="https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html">{copy.escbTerms}</a>.</p>
  </SourceDetails>
</div>

<style>
  :global(dialog.consultation):has(.portfolio) { width: min(760px, 94vw); }
  p { color: var(--muted); max-width: 75ch; }
  .intro { font-size: .94rem; margin: 4px 0 14px; }
  .controls {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    gap: 10px; max-width: 30rem; margin-bottom: 18px;
  }
  label { display: grid; gap: 4px; min-width: 0; color: var(--muted); font-size: .84rem; font-weight: 700; }
  h3 { margin: 0; font-size: .98rem; }
  .comparison, .turn { margin-block: 18px; }
  .comparison p, .turn p { margin: 4px 0 0; font-size: .84rem; }
  .comparison dl { margin: 0; font-size: .88rem; }
  .comparison .foreign { margin-top: 10px; background: var(--tint); border-inline-start: 3px solid var(--jade); padding-inline: .65rem; }
  .change-row {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline;
    gap: 2px 12px; padding: 5px .65rem; border-bottom: 1px solid var(--hair);
  }
  .foreign .change-row { padding-inline: 0; }
  .foreign .change-row:last-child { border-bottom: 0; }
  .lead { font-weight: 800; }
  .breakdown dt { padding-inline-start: .65em; color: var(--muted); }
  .change-row dd { margin: 0 0 0 auto; text-align: right; font-weight: 750; font-variant-numeric: tabular-nums; }
  .turn { border-bottom: 1px solid var(--hair); padding-bottom: 12px; }
  .turn strong { color: var(--ink); }
  caption {
    text-align: left; white-space: normal; padding-bottom: 8px; color: var(--muted);
    font-size: .81rem;
  }
  caption span { display: inline-block; max-inline-size: 100%; margin-right: 12px; }
  .interval { font-size: .93rem; font-weight: 750; color: var(--ink); }
  table { font-variant-numeric: tabular-nums; }
  th { white-space: normal; overflow-wrap: anywhere; }
  th, td { padding: 8px 10px; }
  thead th { vertical-align: bottom; }
  thead .assets { color: var(--violet); border-top: 3px solid; }
  thead .liabilities { color: var(--rise); border-top: 3px solid; }
  thead .balance { color: var(--ink); border-top: 3px solid var(--axis); }
  .balance { background: var(--tint); font-weight: 750; }
  .total td { font-weight: 800; }
  .negative { color: var(--fall); }
  .positive { color: var(--rise); }
  .unavailable { border-block: 1px solid var(--hair); padding-block: 12px; }
  .method, .source { font-size: .83rem; margin: 10px 0 0; }
  .source a { color: var(--ink); font-weight: 700; }
  @container (width < 24rem) {
    th, td { padding-inline: 4px; }
  }
  @container (width < 27rem) {
    .controls { grid-template-columns: minmax(0, 1fr); }
  }
  @container (width < 12rem) {
    tbody td[data-reading-label] { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  }
</style>
