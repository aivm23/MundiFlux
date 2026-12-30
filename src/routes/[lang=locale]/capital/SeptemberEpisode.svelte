<script lang="ts">
  import { ui } from '../../../lib/i18n.ts';
  import { eurSek, eurSekChange } from '../../../lib/eurostat.ts';
  import { euroPortfolioAccessed, euroPortfolioPeriod, euroPortfolioSource } from '../../../lib/euroPortfolio.ts';
  import { euroRatesAccessed, ratesForSession } from '../../../lib/euroRates.ts';
  import SourceDetails from '../SourceDetails.svelte';
  import '../reading-reflow.css';

  const labels = {
    es: {
      retrospective: 'Retrospectiva',
      limit: 'No refleja lo que se sabía en septiembre. Los datos pueden incluir revisiones posteriores. La coincidencia de fechas no demuestra que el cambio de tipos causara los demás movimientos.', measure: 'Indicador',
      quote: 'EUR/SEK, coronas suecas por euro', average: 'Media mensual', nominal: 'Variación nominal:',
      portfolio: 'Transacciones mensuales de cartera (EA21), millones de euros', net: 'Saldo neto',
      balance: 'MundiFlux calcula el saldo: activos − pasivos. Un saldo negativo indica que los no residentes invirtieron más en la eurozona que sus residentes en el exterior.', portfolioSource: 'BCE vía Eurostat (bop_eu6_m)',
      overnight: 'Tipos a un día, en porcentaje anual', dfr: 'Tipo de depósito (DFR)', spread: '€STR − tipo de depósito',
      reference: '€STR de cada fecha de referencia y tipo de depósito en vigor ese día. MundiFlux calcula la diferencia.',
      estrSource: '€STR del BCE', keyRates: 'Tipos oficiales del BCE', bank: 'Liquidez bancaria',
      fxCapture: 'Captura de EUR/SEK:', portfolioAccessed: 'Cartera consultada en Eurostat:',
      ratesAccessed: 'Tipos consultados en el BCE:', noRelease: 'Las fechas de consulta no indican cuándo se publicaron los datos.',
      eurostatTerms: 'Condiciones de Eurostat',
      escbTerms: 'Política de reutilización del SEBC'
    },
    en: {
      retrospective: 'Retrospective',
      limit: 'It does not show what was known in September. The data may include later revisions. The timing alone does not show that the rate change caused the other movements.', measure: 'Measure',
      quote: 'EUR/SEK, Swedish kronor per euro', average: 'Monthly average', nominal: 'Nominal change:',
      portfolio: 'Monthly portfolio transactions (EA21), EUR millions', net: 'Net balance',
      balance: 'MundiFlux calculates the balance: assets − liabilities. A negative balance means non-residents invested more in the euro area than euro area residents invested abroad.', portfolioSource: 'ECB via Eurostat (bop_eu6_m)',
      overnight: 'Overnight rates, annual percentage', dfr: 'Deposit rate (DFR)', spread: '€STR − deposit rate',
      reference: '€STR for each reference date and the deposit rate in force that day. MundiFlux calculates the spread.',
      estrSource: 'ECB €STR', keyRates: 'ECB key interest rates', bank: 'Bank liquidity',
      fxCapture: 'EUR/SEK capture:', portfolioAccessed: 'Portfolio accessed via Eurostat:',
      ratesAccessed: 'Rates accessed from the ECB:', noRelease: 'Access dates do not indicate when the data were released.',
      eurostatTerms: 'Eurostat terms', escbTerms: 'ESCB reuse policy'
    }
  };

  const { lang, t, locale, date, month, change } = $derived(ui());
  const copy = $derived(labels[lang]);
  const months = ['2026-08', '2026-09'];
  const sessions = ['2026-09-15', '2026-09-16'];
  const fx = months.map(period => eurSek.fx.find(row => row.month === period));
  const fxCapture = fx[0]?.firstSeenAt.toISOString();
  const nominal = eurSekChange?.nominal;
  const balances = months.map(period => euroPortfolioPeriod(period, 'month')?.total.netTenths);
  const rates = sessions.map(ratesForSession);
  const quote = $derived(new Intl.NumberFormat(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 }));
  const percent = $derived(new Intl.NumberFormat(locale, {
    style: 'percent', minimumFractionDigits: 3, maximumFractionDigits: 3
  }));
  const signed = $derived(new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: 'always', signDisplay: 'exceptZero'
  }));
  const rate = (thousandths: number) => percent.format(thousandths / 100000);
  const amount = (tenths: number) => signed.format(tenths / 10).replace('-', '−');
  type Row = {
    label: string;
    values: (number | null | undefined)[];
    format: (value: number) => string;
    signed?: boolean;
  };
</script>

{#snippet comparison(caption: string, periods: string[], formatDate: (iso: string) => string, rows: Row[])}
  <table>
    <caption>{caption}</caption>
    <thead>
      <tr>
        <th scope="col">{copy.measure}</th>
        {#each periods as period (period)}
          <th scope="col"><time datetime={period}>{formatDate(period)}</time></th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as { label, values, format, signed } (label)}
        <tr>
          <th scope="row">{label}</th>
          {#each values as value, i}
            <td data-reading-label={formatDate(periods[i])}
              class:gain={signed && value != null && value > 0} class:loss={signed && value != null && value < 0}>
              {value == null ? t.liquidity.noValue : format(value)}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

<div class="september-episode reading-reflow reading-comparison">
  <p class="intro">{copy.retrospective}</p>

  <section>
    <h3>{t.currencies}</h3>
    {@render comparison(copy.quote, months, month, [{ label: copy.average, values: fx.map(row => row?.level), format: quote.format }])}
    <p class="nominal">{copy.nominal} <strong class:gain={nominal != null && nominal > 0} class:loss={nominal != null && nominal < 0}>
      {nominal == null ? t.liquidity.noValue : change(1 + nominal)}
    </strong></p>
    <p class="source">{t.source}: <a href="https://ec.europa.eu/eurostat/databrowser/view/ert_bil_eur_m/default/table?lang=en">Eurostat (ert_bil_eur_m)</a>.</p>
    <p class="related"><a href={`/${lang}/fx/`}>{t.currencies}</a>: {t.prices.open}.</p>
  </section>

  <section>
    <h3>Capital</h3>
    {@render comparison(copy.portfolio, months, month, [{ label: copy.net, values: balances, format: amount, signed: true }])}
    <p>{copy.balance}</p>
    <p class="source">{t.source}: <a href={euroPortfolioSource}>{copy.portfolioSource}</a>.</p>
  </section>

  <section>
    <h3>{t.liquidity.tab}</h3>
    {@render comparison(copy.overnight, sessions, date, [
      { label: '€STR', values: rates.map(row => row?.estrThousandths), format: rate },
      { label: copy.dfr, values: rates.map(row => row?.depositThousandths), format: rate },
      { label: copy.spread, values: rates.map(row => row?.spreadTenthsBp), format: value => `${amount(value)} ${t.liquidity.bp}`, signed: true }
    ])}
    <p>{copy.reference}</p>
    <p class="source">{t.source}:
      <a href="https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_short-term_rate/html/index.en.html">{copy.estrSource}</a> ·
      <a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html">{copy.keyRates}</a>.</p>
    <p class="related"><a href={`/${lang}/liquidity/`}>{t.liquidity.tab}</a>: {copy.bank}.</p>
  </section>

  <p class="limit">{copy.limit}</p>
  <SourceDetails>
    <p>{copy.fxCapture} {#if fxCapture}<time datetime={fxCapture}>{date(fxCapture)}</time>{:else}{t.liquidity.noValue}{/if}.</p>
    <p>{copy.portfolioAccessed} <time datetime={euroPortfolioAccessed}>{date(euroPortfolioAccessed)}</time>.</p>
    <p>{copy.ratesAccessed} <time datetime={euroRatesAccessed}>{date(euroRatesAccessed)}</time>. {copy.noRelease}</p>
    <p><a href="https://ec.europa.eu/eurostat/help/copyright-notice">{copy.eurostatTerms}</a> ·
      <a href="https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html">{copy.escbTerms}</a>.</p>
  </SourceDetails>
</div>

<style>
  :global(dialog.consultation):has(.september-episode) { width: min(640px, 94vw); }
  .intro { margin: 6px 0 16px; font-size: .94rem; }
  .limit { margin: 0 0 14px; font-size: .86rem; }
  section { padding-block: 14px; border-top: 1px solid var(--hair); }
  h3 { margin: 0 0 3px; font-size: 1.05rem; }
  caption { padding-bottom: 5px; text-align: left; font-weight: 650; color: var(--muted); }
  th, td { padding: 5px 4px; }
  th[scope=row] { font-weight: 650; }
  td { font-weight: 780; }
  section p { margin: 6px 0 0; color: var(--muted); font-size: .86rem; }
  .nominal { color: var(--ink); }
  .related a { color: var(--violet); font-weight: 750; }
  @container (width >= 21rem) {
    table { table-layout: fixed; }
    th:first-child { width: 40%; }
  }
  @container (width < 21rem) {
    thead th:first-child { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
  }
</style>
