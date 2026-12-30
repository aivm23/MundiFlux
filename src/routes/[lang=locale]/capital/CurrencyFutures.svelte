<script lang="ts">
  import { contracts, futures, futuresSource, netPositions, type FuturesCurrency } from '../../../lib/currencyFutures.ts';
  import { ui } from '../../../lib/i18n.ts';
  import CurrencySelect from '../fx/CurrencySelect.svelte';
  import ValueSelect from '../ValueSelect.svelte';
  import SourceDetails from '../SourceDetails.svelte';
  import FuturesComparison from './FuturesComparison.svelte';
  import '../reading-reflow.css';

  const { lang, t, locale, date } = $derived(ui());
  const copy = $derived(lang === 'es' ? {
    heading: 'Posicionamiento en futuros',
    timing: 'La fecha de corte indica cuándo se midieron las posiciones; no es la fecha de publicación.',
    reportDate: 'Fecha de corte', openInterest: 'Interés abierto', contracts: 'contratos',
    table: 'Posiciones netas por grupo', group: 'Grupo', net: 'Neto (contratos)', share: '% del interés abierto',
    accessed: 'Datos consultados el',
    gap: '— indica que el interés abierto es cero y no se puede calcular el porcentaje.',
    groups: {
      dealer: 'Intermediarios', assetManager: 'Gestores de activos', leveragedFunds: 'Fondos apalancados',
      otherReportables: 'Otros declarantes', nonReportables: 'No declarantes'
    },
    method: 'Cómo leer las posiciones',
    reading: 'El neto resta cortos de largos. La barra parte de cero: se extiende a la izquierda si predominan los cortos y a la derecha si predominan los largos. Todas las barras usan la misma escala dentro del corte y contrato elegidos.',
    spreading: 'Las posiciones combinadas (spreading) de los declarantes se suman por igual a largos y cortos y se cancelan en el neto. El porcentaje divide el neto entre el interés abierto del contrato en el corte elegido.',
    roles: 'Los intermediarios, como los bancos, ofrecen servicios al mercado; los gestores de activos incluyen fondos de pensiones y aseguradoras; los fondos apalancados incluyen fondos de cobertura. Los otros declarantes no encajan en esos tres grupos. Las posiciones no declaradas se calculan por diferencia.',
    limits: 'Solo futuros de la divisa elegida, sin opciones. Son posiciones en contratos, no flujos de capital, importes en USD ni recomendaciones de inversión.',
    coverage: (reports: number, contracts: number) => `${reports} cortes, ${contracts} contratos del CME.`,
    reuse: 'No se ha verificado una licencia específica del conjunto. Comprueba los derechos aplicables y el material de terceros antes de distribuir este corte.',
    credit: 'Datos gubernamentales de la CFTC. Cálculos de MundiFlux.', policy: 'Política web de la CFTC'
  } : {
    heading: 'Futures positioning',
    timing: 'The report date is the date the positions were measured, not the release date.',
    reportDate: 'Report date', openInterest: 'Open interest', contracts: 'contracts',
    table: 'Net positions by group', group: 'Group', net: 'Net (contracts)', share: '% of open interest',
    accessed: 'Data accessed on',
    gap: '— means open interest is zero and the percentage cannot be calculated.',
    groups: {
      dealer: 'Dealers', assetManager: 'Asset managers', leveragedFunds: 'Leveraged funds',
      otherReportables: 'Other reportables', nonReportables: 'Non-reportables'
    },
    method: 'How to read the positions',
    reading: 'Net is long minus short. The bar starts at zero: it extends left for net shorts and right for net longs. The bars share a scale for the selected report date and contract.',
    spreading: 'Reportable spreading positions count equally on both sides and cancel out of net positions. The percentage divides the net position by open interest for the selected contract and report date.',
    roles: 'Dealers, such as banks, provide market services; asset managers include pension funds and insurers; leveraged funds include hedge funds. Other reportables do not fit those three groups. Non-reportable positions are calculated as the remainder.',
    limits: 'Futures only for the selected currency; no options. These are positions in contracts, not capital flows, USD amounts or investment advice.',
    coverage: (reports: number, contracts: number) => `${reports} reports, ${contracts} CME contracts.`,
    reuse: 'No dataset-specific licence was verified. Check applicable rights and third-party material before distributing this snapshot.',
    credit: 'CFTC government data. Calculations by MundiFlux.', policy: 'CFTC web policy'
  });
  const codes = contracts.map(contract => contract.currency);
  const tableId = $props.id();
  const dates = [...futures.dates].reverse();
  let currency = $state<FuturesCurrency>('EUR');
  let reportDate = $state(futures.through);
  let comparisonDate = $state('');
  const comparisonDates = $derived(['', ...dates.filter(cut => cut !== reportDate)]);
  // Every selectable date has one verified observation for each selectable currency.
  const report = $derived(futures.at(currency, reportDate)!);
  const positions = $derived(netPositions(report, futures.at(currency, comparisonDate)));

  function selectReportDate(cut: string) {
    reportDate = cut;
    if (comparisonDate === cut) comparisonDate = '';
  }
  const peak = $derived(Math.max(1, ...report.groups.map(({ net }) => Math.abs(net))));
  const number = $derived(new Intl.NumberFormat(locale));
  const signed = $derived(new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }));
  const percentage = $derived(new Intl.NumberFormat(locale, {
    style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
  }));
  const formatShare = (share: number | null) => share === null ? '—' : percentage.format(share).replace('-', '−');
</script>

<div class="futures reading-reflow reading-comparison">
  <p>
    <strong>{copy.heading}.</strong> {copy.timing}
  </p>

  <div class="selection">
    <label>
      {t.currency}
      <CurrencySelect label={t.currency} value={currency} {codes} onchange={code => currency = code as FuturesCurrency} />
    </label>
    <label>
      {copy.reportDate}
      <ValueSelect label={copy.reportDate} bind:value={() => reportDate, selectReportDate} options={dates} format={date} />
    </label>
    <label>
      {t.liquidity.comparisonDate}
      <ValueSelect label={t.liquidity.comparisonDate} bind:value={comparisonDate} options={comparisonDates}
        format={cut => cut ? date(cut) : t.liquidity.noComparison} />
    </label>
    <div class="interest" aria-live="polite">
      <p>{currency} · CME · CFTC {report.code}</p>
      <p>{copy.openInterest}: <strong>{number.format(report.openInterest)}</strong> {copy.contracts}</p>
    </div>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Allow keyboard scrolling when enlarged text needs wider columns.) -->
  <div class="positions" role="region" aria-labelledby={tableId} tabindex="0">
    <table>
      <caption id={tableId} class="sr">{copy.table}</caption>
      <thead>
        <tr>
          <th scope="col">{copy.group}</th><th scope="col">{copy.net}</th><th scope="col">{copy.share}</th>
        </tr>
      </thead>
      <tbody>
        {#each positions.rows as { key, start, end } (key)}
          {@const { net, share } = positions.later?.date === reportDate ? end! : start}
          {@const shift = net / peak * 48}
          <tr>
            <th scope="row">{copy.groups[key]}</th>
            <td data-reading-label={copy.net} class="net" class:gain={net > 0} class:loss={net < 0}>
              <div>
                <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 6h100" stroke="var(--hair)" />
                  <rect x={50 + Math.min(0, shift)} y="2" width={Math.abs(shift)} height="8" rx="1" fill="currentColor" />
                  <path d="M50 0v12" stroke="var(--axis)" vector-effect="non-scaling-stroke" />
                </svg>
                <strong>{signed.format(net).replace('-', '−')}</strong>
              </div>
            </td>
            <td data-reading-label={copy.share}>{formatShare(share)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  {#if positions.later}
    <FuturesComparison {positions} groups={copy.groups} groupLabel={copy.group} {formatShare} />
  {:else if report.openInterest === 0}
    <p>{copy.gap}</p>
  {/if}
  <p class="limits">{copy.limits}</p>
  <SourceDetails label={copy.method}>
    <p><time datetime={futures.dates[0]}>{date(futures.dates[0])}</time> – <time datetime={futures.through}>{date(futures.through)}</time> ·
      {copy.coverage(dates.length, contracts.length)}</p>
    <p>{copy.accessed} <time datetime={futures.accessed}>{date(futures.accessed)}</time>.</p>
    <p>{copy.reuse}</p>
    <p>{copy.reading}</p>
    <p>{copy.spreading}</p>
    <p>{copy.roles}</p>
  </SourceDetails>
  <p class="source">
    {t.source}: <a href={futuresSource}>CFTC TFF – Futures Only</a>.
    {copy.credit} <a href="https://www.cftc.gov/WebPolicy/index.htm">{copy.policy}</a>.
  </p>
</div>

<style>
  :global(dialog.consultation):has(.futures) { width: min(840px, 94vw); }
  p { max-width: 76ch; margin: 8px 0; color: var(--muted); font-size: .88rem; }
  p strong { color: var(--ink); }
  .selection { display: grid; grid-template-columns: minmax(0, 1.2fr) repeat(2, minmax(0, 1fr)) auto; gap: 10px 16px; align-items: end; margin-block: 16px 12px; }
  label { display: grid; gap: 3px; min-width: 0; color: var(--muted); font-size: .84rem; font-weight: 750; }
  .interest { text-align: right; }
  .interest p { margin: 0; }
  .interest p:first-child { font-size: .81rem; }
  .interest strong { font-size: 1.15rem; }
  .positions { overflow-x: auto; }
  table { line-height: 1.35; }
  th:first-child { width: 33%; white-space: normal; overflow-wrap: anywhere; }
  thead { background: var(--tint); }
  thead th { font-size: .82rem; }
  th, td { padding: 10px 6px; }
  .net { width: 38%; }
  .net div { display: grid; grid-template-columns: minmax(0, 1fr) 8ch; align-items: center; gap: 8px; }
  .net svg { width: 100%; height: 12px; }
  .limits { margin-top: 12px; overflow-wrap: anywhere; }
  .source { font-size: .82rem; margin-bottom: 0; }
  a { color: var(--ink); font-weight: 700; }
  @container (width < 41rem) {
    .selection { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .interest { grid-column: 1 / -1; text-align: left; }
    th, td { padding-inline: 4px; }
    .net div { grid-template-columns: auto; gap: 2px; }
    .net svg { grid-row: 2; height: 9px; }
  }
  @container (width < 25rem) {
    .selection { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  }
  @container (width < 21rem) {
    th:first-child, .net { width: auto; }
  }
</style>
