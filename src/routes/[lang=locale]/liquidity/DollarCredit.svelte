<script lang="ts">
  import { scaleLinear } from 'd3-scale';
  import { dollarCredit, dollarCreditAccessed, dollarCreditSource } from '../../../lib/dollarCredit.ts';
  import { ui } from '../../../lib/i18n.ts';
  import SourceDetails from '../SourceDetails.svelte';
  import ValueSelect from '../ValueSelect.svelte';
  import '../reading-reflow.css';

  const copyByLanguage = {
    es: {
      scope: 'Deuda en dólares de prestatarios no bancarios residentes fuera de Estados Unidos.',
      definition: 'Incluye crédito transfronterizo y local en moneda extranjera. Mide deuda pendiente, no flujos ni la liquidez mundial. Los prestamistas no tienen que ser estadounidenses.',
      quarter: 'Trimestre', publisher: 'Banco de Pagos Internacionales (BIS)',
      chart: 'Evolución del crédito total', selected: 'Selección', reading: 'Crédito en dólares',
      instrument: 'Instrumento', units: 'Miles de millones de USD', growth: 'Variación interanual ajustada',
      total: 'Total publicado', loans: 'Préstamos bancarios', debt: 'Títulos de deuda internacionales',
      coverage: 'Ocho trimestres observados',
      method: 'El BIS encadena cuatro variaciones trimestrales ajustadas por tipos de cambio y rupturas de serie. Las tasas no se calculan a partir de los saldos.',
      rounding: 'Los saldos se muestran con dos decimales; la suma de préstamos y títulos no sustituye el total publicado.',
      difference: (usd: string, below: boolean) =>
        `En 2025-T2 los componentes suman ${usd} USD ${below ? 'menos' : 'más'} que el total del BIS, antes del redondeo de la consulta.`,
      methodology: 'Metodología del BIS',
      accessed: 'Datos del BIS consultados el',
      notRelease: 'Esta fecha no indica cuándo publicó o revisó los datos el BIS.',
      translation: 'Traducción no oficial de MundiFlux.',
      reuse: 'Los datos son de acceso gratuito. La atribución no implica el aval del BIS. El BIS no garantiza las cifras ni ofrece asesoramiento de inversión.',
      terms: 'Condiciones estadísticas del BIS'
    },
    en: {
      scope: 'US dollar debt of non-bank borrowers resident outside the United States.',
      definition: 'This includes cross-border and local credit in foreign currency. It measures outstanding debt, not flows or global liquidity. Lenders need not be US residents.',
      quarter: 'Quarter', publisher: 'Bank for International Settlements (BIS)',
      chart: 'Total credit over time', selected: 'Selected', reading: 'Dollar credit',
      instrument: 'Instrument', units: 'USD billions', growth: 'Adjusted year-on-year change',
      total: 'Published total', loans: 'Bank loans', debt: 'International debt securities',
      coverage: 'Eight observed quarters',
      method: 'The BIS chains four quarterly changes adjusted for exchange rates and breaks in series. The rates are not calculated from balances.',
      rounding: 'Balances are shown to two decimal places; adding the components does not replace the published total.',
      difference: (usd: string, below: boolean) =>
        `In 2025-Q2 the components add up to USD ${usd} ${below ? 'less' : 'more'} than the BIS total, before rounding for display.`,
      methodology: 'BIS methodology',
      accessed: 'BIS data accessed on',
      notRelease: 'This is not the BIS publication or revision date.',
      translation: 'Unofficial MundiFlux translation.',
      reuse: 'The data are freely accessible. Attribution does not imply BIS endorsement. The BIS does not guarantee the figures or offer investment advice.',
      terms: 'BIS terms for statistics'
    }
  };

  const { lang, t, date, locale } = $derived(ui());
  const copy = $derived(copyByLanguage[lang]);
  const quarterLabel = (quarter: string) => lang === 'es' ? quarter.replace('Q', 'T') : quarter;
  const amount = $derived(new Intl.NumberFormat(locale, {
    useGrouping: 'always', minimumFractionDigits: 2, maximumFractionDigits: 2
  }));
  const percent = $derived(new Intl.NumberFormat(locale, {
    style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 3, maximumFractionDigits: 3
  }));
  const axis = $derived(new Intl.NumberFormat(locale, { useGrouping: 'always' }));
  const id = $props.id();

  const quarters = dollarCredit.map(row => row.quarter);
  const first = quarters[0];
  const latest = quarters.at(-1)!;
  let quarter = $state(latest);
  const selected = $derived(quarters.indexOf(quarter));
  const current = $derived(dollarCredit[selected]);
  const reading = $derived([
    { label: copy.total, ...current.total },
    { label: copy.loans, ...current.bankLoans },
    { label: copy.debt, ...current.debtSecurities }
  ]);

  const compared = dollarCredit.find(row => row.quarter === '2025-Q2');
  // Compare in exact thousands of USD, before converting balances for display.
  const thousands = (usdMillions: number) => Math.round(usdMillions * 1000);
  const differenceUsd = compared ? 1000 * (thousands(compared.total.usdMillions)
    - thousands(compared.bankLoans.usdMillions) - thousands(compared.debtSecurities.usdMillions)) : 0;

  const totals = dollarCredit.map(row => row.total.usdMillions / 1000);
  const x = scaleLinear([0, quarters.length - 1], [8, 632]);
  const y = scaleLinear([Math.min(...totals), Math.max(...totals)], [144, 8]).nice(4);
  const points = totals.map((total, i) => `${x(i)},${y(total)}`).join(' ');
  const history = $derived(quarters.map((key, i) => `${quarterLabel(key)}: ${amount.format(totals[i])}`).join('; '));
</script>

<div class="dollar-credit reading-reflow">
  <p>{copy.scope}</p>
  <div class="selection">
    <label>
      <span>{copy.quarter}</span>
      <ValueSelect label={copy.quarter} bind:value={quarter} options={quarters} format={quarterLabel} />
    </label>
    <div class="source">
      {t.source}: <a href={dollarCreditSource}>{copy.publisher} · GLI E2.1</a>
    </div>
  </div>

  <div class="reading reading-comparison">
    <figure>
      <figcaption>{copy.chart} <small>({copy.units})</small></figcaption>
      <div class="chart">
        <div class="scale" aria-hidden="true">
          <span>{axis.format(y.domain()[1])}</span>
          <span>{axis.format(y.domain()[0])}</span>
        </div>
        <div class="series">
          <svg role="img" aria-label={copy.chart} aria-describedby={`${id}-history`}
            viewBox="0 0 640 152" preserveAspectRatio="none">
            <desc id={`${id}-history`}>{copy.selected}: {quarterLabel(quarter)}: {amount.format(totals[selected])}.
              {copy.units}. {history}.</desc>
            <path d="M8 8H632 M8 144H632" class="grid" vector-effect="non-scaling-stroke" />
            <polyline {points} vector-effect="non-scaling-stroke" />
            <line x1={x(selected)} x2={x(selected)} y1="8" y2="144" class="cursor" vector-effect="non-scaling-stroke" />
            <circle cx={x(selected)} cy={y(totals[selected])} r="3" class="cursor" vector-effect="non-scaling-stroke" />
          </svg>
          <div class="dates" aria-hidden="true">
            <span>{quarterLabel(first)}</span><span>{quarterLabel(latest)}</span>
          </div>
        </div>
      </div>
    </figure>

    <table>
      <caption class="sr">{copy.reading}: {quarterLabel(quarter)}</caption>
      <thead><tr><th scope="col">{copy.instrument}</th><th scope="col">{copy.units}</th><th scope="col">{copy.growth}</th></tr></thead>
      <tbody>
        {#each reading as row, i (row.label)}
          <tr class:published={i === 0}>
            <th scope="row">{row.label}</th>
            <td data-reading-label={copy.units}>{amount.format(row.usdMillions / 1000)}</td>
            <td data-reading-label={copy.growth}>{percent.format(row.adjustedYearOnYear / 100).replace('-', '−')}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p>{copy.method} {copy.rounding}</p>
  <SourceDetails>
    <p>{copy.definition}</p>
    <p>{copy.coverage}: {quarterLabel(first)} – {quarterLabel(latest)}.{differenceUsd
      ? ` ${copy.difference(axis.format(Math.abs(differenceUsd)), differenceUsd > 0)}` : ''}</p>
    <p><a href="https://www.bis.org/statistics/gli/gli_methodology.pdf">{copy.methodology}</a>.</p>
    <p>{copy.accessed} <time datetime={dollarCreditAccessed}>{date(dollarCreditAccessed)}</time>. {copy.notRelease}</p>
    <p><span>{copy.translation}</span> {copy.reuse}
      <a href="https://data.bis.org/help/legal">{copy.terms}</a>.</p>
  </SourceDetails>
</div>

<style>
  :global(dialog.consultation):has(.dollar-credit) { width: min(1020px, 94vw); }
  p { max-width: 76ch; margin: 6px 0 12px; color: var(--muted); font-size: .89rem; }
  .selection { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 8px 24px; margin-bottom: 16px; }
  label { display: grid; gap: 3px; min-width: 0; color: var(--muted); font-size: .84rem; font-weight: 750; }
  .source, .dates, .scale { font-size: .8rem; color: var(--muted); }
  .source a, .published { color: var(--violet); font-weight: 800; }
  .reading { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 16px 24px; }
  figure { margin: 0; padding: 12px 10px; background: var(--surface); border-radius: 8px; }
  figcaption { margin-bottom: 8px; font-size: .9rem; font-weight: 750; }
  figcaption small { font-weight: 600; }
  .chart { --plot-height: 135px; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px; }
  /* Align the labels with the guides in the viewBox. */
  .scale {
    display: grid; grid-template-rows: 0 1fr 0; align-items: center;
    height: var(--plot-height); padding-block: calc(var(--plot-height) * 8 / 152);
  }
  .scale span:last-child { grid-row: 3; }
  svg { display: block; width: 100%; height: var(--plot-height); fill: none; }
  .grid { stroke: var(--axis); }
  polyline { stroke: var(--jade); stroke-width: 2; stroke-linejoin: round; }
  .cursor { stroke: var(--violet); stroke-width: 1.5; }
  circle.cursor { fill: var(--raised); stroke-width: 3; }
  .dates { display: flex; justify-content: space-between; gap: 6px; }
  table { line-height: 1.35; font-variant-numeric: tabular-nums; }
  th, td { padding: 6px 4px; }
  th[scope=row] { font-weight: inherit; }
  td { overflow-wrap: normal; }

  @container (width < 45rem) {
    .reading { grid-template-columns: minmax(0, 1fr); }
  }
  @container (width < 16rem) {
    .series { display: contents; }
    .dates { grid-column: 1 / -1; }
    .dates span:last-child { text-align: right; }
  }
</style>
