<script lang="ts">
  import { scaleLinear } from 'd3-scale';
  import { bankLiquidity, bankLiquidityAccessed, bankLiquiditySource, excessFromComponents } from '../../../lib/bankLiquidity.ts';
  import { euroRatesAccessed, euroRatesThrough, ratesForSession } from '../../../lib/euroRates.ts';
  import { ui } from '../../../lib/i18n.ts';
  import ObservationSelect from '../ObservationSelect.svelte';
  import SourceDetails from '../SourceDetails.svelte';
  import '../reading-reflow.css';

  const copyByLanguage = {
    es: {
      scope: 'Sistema bancario de la zona del euro. Son saldos diarios del Eurosistema, no flujos ni una medida de la liquidez mundial.',
      latest: 'Último saldo disponible:', publisher: 'Banco Central Europeo', units: 'Millones de euros',
      chart: 'Evolución del exceso de liquidez publicado', balances: 'Saldos de la sesión',
      published: 'Exceso de liquidez publicado', accounts: 'Cuentas corrientes', reserves: 'Reservas obligatorias',
      deposits: 'Facilidad de depósito', lending: 'Facilidad marginal de crédito', check: 'Comprobación con componentes',
      method: 'Cuentas corrientes − reservas obligatorias + facilidad de depósito − facilidad marginal de crédito.',
      rounding: 'Como los componentes están redondeados a millones, la comprobación puede diferir en 1 o 2 millones de euros y no sustituye el total publicado por el BCE.',
      coverage: (sessions: number) => `${sessions} saldos diarios del sistema bancario de la zona del euro.`,
      reuse: 'La política del SEBC contempla la reutilización gratuita de estadísticas públicas sin modificar, con atribución. Comprueba los derechos de terceros y de redistribución de extractos.',
      policy: 'Política de reutilización del SEBC',
      rates: 'Tipos a un día', depositRate: 'Tipo de la facilidad de depósito (DFR)', spread: '€STR − tipo de depósito',
      rateUnits: 'Los tipos se expresan en porcentaje anual, no en millones de euros.',
      spreadSign: 'Un diferencial negativo indica que el €STR está por debajo del tipo de depósito.',
      missingRate: 'No hay un €STR disponible para esta fecha de referencia; no se calcula el diferencial.',
      balanceSource: 'Saldos del Eurosistema', rateSources: 'Fuentes de los tipos',
      balanceAccess: 'Consulta de los saldos al BCE:', rateAccess: 'Consulta de los tipos al BCE:',
      attribution: 'Fuente de los valores sin modificar: estadísticas del BCE. La comprobación con componentes y el diferencial son cálculos de MundiFlux.',
      ecbEstr: '€STR del BCE', reference: 'Última fecha de referencia del €STR:',
      ecbDfr: 'Tipo de la facilidad de depósito del BCE (DFR)', estrDisclaimer: 'Aviso legal del €STR',
      effective: 'Se aplica el tipo vigente en la sesión, según su fecha de entrada en vigor.'
    },
    en: {
      scope: 'Euro area banking system. These are Eurosystem daily balances, not flows or global liquidity.',
      latest: 'Latest balance available:', publisher: 'European Central Bank', units: 'Millions of euros',
      chart: 'Published excess liquidity over time', balances: 'Session balances',
      published: 'Published excess liquidity', accounts: 'Current accounts', reserves: 'Reserve requirements',
      deposits: 'Deposit facility', lending: 'Marginal lending facility', check: 'Check from components',
      method: 'Current accounts − reserve requirements + deposit facility − marginal lending facility.',
      rounding: 'The components are rounded to millions, so the check can differ by 1 or 2 million euros and does not replace the total published by the ECB.',
      coverage: (sessions: number) => `${sessions} daily balances for the euro area banking system.`,
      reuse: 'The ESCB policy covers free reuse of unmodified public statistics with attribution. Check rights for third-party material and redistribution of extracts.',
      policy: 'ESCB reuse policy',
      rates: 'Overnight rates', depositRate: 'Deposit facility rate (DFR)', spread: '€STR − deposit rate',
      rateUnits: 'Rates are annual percentages, not millions of euros.',
      spreadSign: 'A negative spread means €STR is below the deposit rate.',
      missingRate: 'No €STR is available for this reference date, so there is no spread.',
      balanceSource: 'Eurosystem balances', rateSources: 'Rate sources',
      balanceAccess: 'Balances accessed from the ECB:', rateAccess: 'Rates accessed from the ECB:',
      attribution: 'Source for the unmodified values: ECB statistics. The components check and spread are calculated by MundiFlux.',
      ecbEstr: 'ECB €STR', reference: 'Latest €STR reference date:',
      ecbDfr: 'ECB deposit facility rate (DFR)', estrDisclaimer: '€STR disclaimer',
      effective: 'The deposit rate is the one in force on the session date, based on its effective date.'
    }
  };

  const { lang, t, date, locale } = $derived(ui());
  const copy = $derived(copyByLanguage[lang]);
  const number = $derived(new Intl.NumberFormat(locale));
  const percent = $derived(new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 3, maximumFractionDigits: 3 }));
  const signed = $derived(new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' }));
  const id = $props.id();
  const dates = bankLiquidity.map(row => row.date);
  const first = bankLiquidity[0];
  const latest = bankLiquidity.at(-1)!;
  let session = $state(latest.date);
  const current = $derived(bankLiquidity.find(row => row.date === session)!);
  const rates = $derived(ratesForSession(session));

  const values = bankLiquidity.map(row => row.excessLiquidity);
  const x = scaleLinear([Date.parse(first.date), Date.parse(latest.date)], [8, 632]);
  const y = scaleLinear([Math.min(...values), Math.max(...values)], [144, 8]).nice(4);
  const points = bankLiquidity.map(row => `${x(Date.parse(row.date))},${y(row.excessLiquidity)}`).join(' ');
  const cursorX = $derived(x(Date.parse(current.date)));
  const cursorY = $derived(y(current.excessLiquidity));
</script>

<div class="bank-liquidity reading-reflow">
  <p>{copy.scope}</p>
  <div class="selection">
    <ObservationSelect label={t.session} bind:value={session} {dates} />
    <div class="source">
      <div>{copy.latest} <time datetime={latest.date}>{date(latest.date)}</time></div>
      {t.source}: <a href={bankLiquiditySource}>{copy.publisher}</a>
    </div>
  </div>

  <div class="reading">
    <figure>
      <figcaption>{copy.chart} <small>({copy.units})</small></figcaption>
      <div class="chart">
        <div class="scale" aria-hidden="true">
          <span>{number.format(y.domain()[1])}</span>
          <span>{number.format(y.domain()[0])}</span>
        </div>
        <div class="series">
          <svg role="img" aria-label={copy.chart} aria-describedby={`${id}-level`}
            viewBox="0 0 640 152" preserveAspectRatio="none">
            <desc id={`${id}-level`}>{date(current.date)}: {number.format(current.excessLiquidity)}. {copy.units}.</desc>
            <path d="M8 8H632 M8 144H632" class="grid" vector-effect="non-scaling-stroke" />
            <polyline {points} vector-effect="non-scaling-stroke" />
            <line x1={cursorX} x2={cursorX} y1="8" y2="144" class="cursor" vector-effect="non-scaling-stroke" />
            <circle cx={cursorX} cy={cursorY} r="2" class="cursor" vector-effect="non-scaling-stroke" />
          </svg>
          <div class="dates">
            <time datetime={first.date}>{date(first.date)}</time>
            <time datetime={latest.date}>{date(latest.date)}</time>
          </div>
        </div>
      </div>
    </figure>

    <table>
      <caption class="sr">{copy.balances}: {date(current.date)}</caption>
      <thead><tr><th scope="col">{copy.balances}</th><th scope="col">{copy.units}</th></tr></thead>
      <tbody>
        <tr class="published"><th scope="row">{copy.published}</th><td>{number.format(current.excessLiquidity)}</td></tr>
        <tr><th scope="row">{copy.accounts}</th><td>{number.format(current.currentAccounts)}</td></tr>
        <tr><th scope="row">{copy.reserves}</th><td>{number.format(current.reserveRequirements)}</td></tr>
        <tr><th scope="row">{copy.deposits}</th><td>{number.format(current.depositFacility)}</td></tr>
        <tr><th scope="row">{copy.lending}</th><td>{number.format(current.marginalLendingFacility)}</td></tr>
        <tr><th scope="row">{copy.check}</th><td>{number.format(excessFromComponents(current))}</td></tr>
      </tbody>
    </table>
  </div>
  <p>{copy.method} {copy.rounding}</p>
  {#if rates}
    <section class="rates" aria-labelledby={`${id}-rates`}>
      <header>
        <h3 id={`${id}-rates`}>{copy.rates}</h3>
        <time datetime={session}>{date(session)}</time>
      </header>
      <p>{copy.rateUnits}</p>
      <dl>
        <div><dt>€STR</dt><dd>{rates.estrThousandths === null ? t.liquidity.noValue : percent.format(rates.estrThousandths / 100000)}</dd></div>
        <div><dt>{copy.depositRate}</dt><dd>{percent.format(rates.depositThousandths / 100000)}</dd></div>
        <div><dt>{copy.spread}</dt><dd>{rates.spreadTenthsBp === null ? t.liquidity.noValue
          : `${signed.format(rates.spreadTenthsBp / 10).replace('-', '−')} ${t.liquidity.bp}`}</dd></div>
      </dl>
      <p>{rates.spreadTenthsBp === null ? copy.missingRate : copy.spreadSign}</p>
    </section>
  {/if}
  <SourceDetails>
    <h3>{copy.balanceSource}</h3>
    <p><time datetime={first.date}>{date(first.date)}</time> – <time datetime={latest.date}>{date(latest.date)}</time> ·
      {copy.coverage(bankLiquidity.length)}</p>
    <p>{copy.balanceAccess} <time datetime={bankLiquidityAccessed}>{date(bankLiquidityAccessed)}</time>.</p>
    <p>{copy.attribution}</p>
    <p>{copy.reuse} <a href="https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html">{copy.policy}</a>.</p>
    <section class="rate-details" aria-labelledby={`${id}-rate-sources`}>
      <h3 id={`${id}-rate-sources`}>{copy.rateSources}</h3>
      <p><a href="https://data.ecb.europa.eu/data/datasets/EST/EST.B.EU000A2X2A25.WT">{copy.ecbEstr}</a>.
        {copy.reference} <time datetime={euroRatesThrough}>{date(euroRatesThrough)}</time>.
        <a href="https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_short-term_rate/html/index.en.html#disclaimer">{copy.estrDisclaimer}</a>.</p>
      <p><a href="https://data.ecb.europa.eu/data/datasets/FM/FM.D.U2.EUR.4F.KR.DFR.LEV">{copy.ecbDfr}</a>.
        {copy.effective}</p>
      <p>{copy.rateAccess} <time datetime={euroRatesAccessed}>{date(euroRatesAccessed)}</time>.</p>
    </section>
  </SourceDetails>
</div>

<style>
  :global(dialog.consultation):has(.bank-liquidity) { width: min(1020px, 94vw); }
  p { max-width: 76ch; margin: 6px 0 12px; color: var(--muted); font-size: .89rem; }
  .selection { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 8px 24px; margin-bottom: 16px; }
  .source, .dates, .scale { font-size: .8rem; color: var(--muted); }
  .source a, .published { color: var(--violet); font-weight: 800; }
  .reading { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 330px); align-items: start; gap: 16px 24px; }
  figure { margin: 0; padding: 12px 10px; background: var(--surface); border-radius: 8px; }
  figcaption { margin-bottom: 8px; font-size: .9rem; font-weight: 750; }
  figcaption small { font-weight: 600; }
  .chart { --plot-height: 135px; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px; }
  /* Center the labels on the guides at 8 and 144 in the 152-unit viewBox. */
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
  table { line-height: 1.35; }
  th, td { padding: 6px 4px; }
  th[scope=row] { font-weight: inherit; }
  h3 { margin: 0 0 4px; font-size: 1rem; font-weight: 750; }
  .rates, .rate-details { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--hair); }
  .rates header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; }
  .rates time { font-size: .84rem; color: var(--muted); }
  .rates dl { max-width: 30rem; margin: 8px 0; font-size: .9rem; }
  .rates dl div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; padding: 3px 0; }
  .rates dd { margin: 0 0 0 auto; text-align: right; font-weight: 750; }
  .rate-details p { margin: 0 0 8px; font-size: inherit; }
  @container (width < 41rem) {
    .reading { grid-template-columns: minmax(0, 1fr); }
  }
  @container (width < 16rem) {
    .series { display: contents; }
    .dates { grid-column: 1 / -1; }
    .dates time:last-child { text-align: right; }
  }
</style>
