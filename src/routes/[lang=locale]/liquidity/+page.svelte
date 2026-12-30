<script lang="ts">
  import { onMount } from 'svelte';
  import { scaleLinear } from 'd3-scale';
  import { ui } from '../../../lib/i18n.ts';
  import { analyzeTreasuryCurve, curves, maturityMonths, treasuryAccessed, treasuryThrough } from '../../../lib/treasury.ts';
  import Icon from '../../../lib/Icon.svelte';
  import Site from '../Site.svelte';
  import ObservationSelect from '../ObservationSelect.svelte';
  import Consultation from '../Consultation.svelte';
  import QuestionsLink from '../QuestionsLink.svelte';
  import SourceDetails from '../SourceDetails.svelte';
  import { dismissOnBackdrop } from '../fx/dismissOnBackdrop.ts';
  import Curve from './Curve.svelte';

  const { t, date, locale, lang } = $derived(ui());
  const copy = $derived(t.liquidity);
  const percent = $derived(new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2 }));
  const signed = $derived(new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }));
  const rate = (bp: number) => percent.format(bp / 10000);
  const signedBp = (bp: number) => signed.format(bp).replace('-', '−');
  const treasurySource = (type: 'nominal' | 'real', year: string) =>
    `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_${type === 'real' ? 'real_' : ''}yield_curve&field_tdr_date_value=${year}`;
  const dates = curves.map(row => row.date);
  const latestYear = treasuryThrough.slice(0, 4);
  const earlierYears = [...new Set(dates.map(day => day.slice(0, 4)))].filter(year => year !== latestYear);
  const last = curves.length - 1;
  let ready = $state(false);
  let method: HTMLDialogElement;
  let session = $state(last);
  let comparisonDate = $state('');
  let selected = $state(maturityMonths.indexOf(120));
  let preview = $state<number>();
  const at = $derived(preview ?? selected);
  const current = $derived(curves[session]);
  const comparison = $derived(curves.find(row => row.date === comparisonDate));
  const { earlier, later, changesBp, spreads, real } = $derived(analyzeTreasuryCurve(current, comparison));
  const reading = $derived([
    { label: copy.nominal, primary: current.bp[at], compared: comparison?.bp[at], change: changesBp?.[at] },
    { label: copy.tips, primary: real.primary?.bp[at], compared: real.comparison?.bp[at], change: real.changesBp?.[at] },
    { label: copy.compensation, primary: real.primary?.compensationBp[at], compared: real.comparison?.compensationBp[at],
      change: real.compensationChangesBp?.[at] }
  ]);
  const commonMaturities = $derived(maturityMonths.flatMap((months, i) => real.primary?.bp[i] != null ? [{ months, i }] : []));
  const trendX = scaleLinear([0, last], [0, 85]);
  const trend = maturityMonths.map((_, i) => {
    const values = curves.map(row => row.bp[i]);
    const y = scaleLinear([Math.min(...values), Math.max(...values)], [21, 3]);
    return values.map((v, j) => `${trendX(j)},${y(v)}`).join(' ');
  });
  onMount(() => { ready = true; });

  function choose(i: number) {
    preview = undefined;
    selected = i;
  }
</script>

{#snippet yieldMethod()}
  <p>{copy.description} {copy.method}</p>
  <p>{copy.units}</p>
  <p>{copy.realMethod} {copy.compensationRule}</p>
  <p>{copy.reading} {copy.smallCharts}</p>
  <p>{copy.spreadRule} {copy.deltaRule}</p>
{/snippet}

{#snippet yieldAmount(value: number | null | undefined, label: string, delta = false)}
  <dd>
    <span class="sr yield-cell-label">{label}: </span>
    {#if value == null}
      <span class="sr">{copy.noValue}</span><span class="amount" aria-hidden="true">—</span>
    {:else}
      <span class="amount">{delta ? `${signedBp(value)} ${copy.bp}` : rate(value)}</span>
    {/if}
  </dd>
{/snippet}

<Site section="liquidity" fragment="" method={() => method.showModal()}>
  {#snippet credits()}
    <p>{t.publisher} <a href="https://github.com/aivm23">aivm23</a>.</p>
    <p>{copy.source} · {copy.nominal} (015-DO-020) · {copy.tips} (015-DO-036):
      <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a>.</p>
  {/snippet}
  <main class="wrap">
    <div class="heading">
      <h1>{copy.heading}</h1>
      <div class="references">
        <div class="asof">{copy.snapshot} <time datetime={treasuryThrough}>{date(treasuryThrough)}</time></div>
        {#if ready}
          <QuestionsLink />
        {/if}
      </div>
    </div>
    <div class="board">
      <section class="studio" aria-label={copy.annual}>
        <div class="pair">
          <h2>{copy.instrument}</h2>
          <div class="quote">
            <strong>{copy.maturity(maturityMonths[at])}</strong>
            <b class="change">{rate(current.bp[at])}</b>
          </div>
        </div>
        {#if ready}
          <div class="between legend">
            <span><i class="stroke date-stroke" aria-hidden="true"></i>{copy.annual} (%) <time datetime={current.date}>{date(current.date)}</time></span>
            {#if comparison}
              <span><i class="stroke date-stroke second" aria-hidden="true"></i><time datetime={comparison.date}>{date(comparison.date)}</time></span>
            {/if}
            <div class="series-key">
              <span><i class="series-marker" aria-hidden="true"></i>{copy.nominal} <span class="sr">{copy.nominalMarker}</span></span>
              <span><i class="series-marker diamond" aria-hidden="true"></i>{copy.tips} <span class="sr">{copy.realMarker}</span></span>
            </div>
          </div>
          <Curve bp={current.bp} comparisonBp={comparison?.bp} realBp={real.primary?.bp}
            comparisonRealBp={real.comparison?.bp} {at} {choose} inspect={i => preview = i} />
          <div class="ruler">
            <div class="date"><Icon name="calendar" size={16} />{date(curves[0].date)}</div>
            <div class="slider">
              <input type="range" min="0" max={last} value={session} aria-label={t.session}
                aria-valuetext={`${date(current.date)} · ${copy.maturity(maturityMonths[selected])}: ${rate(current.bp[selected])}`}
                oninput={e => { preview = undefined; session = e.currentTarget.valueAsNumber; }} />
            </div>
            <div class="steppers">
              <button aria-label={t.previous} disabled={!session} onclick={() => session--}><Icon name="previous" /></button>
              <strong>{date(current.date)}</strong>
              <button aria-label={t.next} disabled={session === last} onclick={() => session++}><Icon name="next" /></button>
            </div>
          </div>
          <div class="comparison">
            <ObservationSelect label={copy.comparisonDate} bind:value={comparisonDate} {dates}
              empty={{ label: copy.noComparison, clear: copy.removeComparison }} />
          </div>
          <p class="reading">{copy.reading}</p>
          <section class="yield-reading" id="yield-reading" aria-labelledby="yield-heading">
            <h2 id="yield-heading">{copy.breakdown(copy.maturity(maturityMonths[at]))}</h2>
            <div class="yield-rows" class:three-values={comparison !== undefined}>
              <div class="yield-head" aria-hidden="true">
                <time class="first-value" datetime={current.date}>{date(current.date)}</time>
                {#if comparison}
                  <time datetime={comparison.date}>{date(comparison.date)}</time>
                  <span>{copy.delta}</span>
                {/if}
              </div>
              <dl>
                {#each reading as { label, primary, compared, change }}
                  <div class="yield-row">
                    <dt>{label}</dt>
                    {@render yieldAmount(primary, date(current.date))}
                    {#if comparison}
                      {@render yieldAmount(compared, date(comparison.date))}
                      {@render yieldAmount(change, t.change, true)}
                    {/if}
                  </div>
                {/each}
              </dl>
            </div>
            {#if comparison}<p class="help">{copy.deltaRule}</p>{/if}
            <p class="help">{real.primary?.bp[at] == null ? copy.noRealYield : copy.compensationRule}</p>
          </section>
        {:else}
          <p class="reading">{copy.description}</p>
          <section class="yield-reading" id="fixed-yield-reading" aria-labelledby="fixed-yield-heading">
            <h2 id="fixed-yield-heading">{copy.commonYields}</h2>
            <time datetime={current.date}>{date(current.date)}</time>
            <div class="yield-rows three-values">
              <div class="yield-head" aria-hidden="true">
                <span class="first-value">{copy.nominal}</span><span>{copy.tips}</span><span>{copy.compensation}</span>
              </div>
              <dl>
                {#each commonMaturities as { months, i }}
                  <div class="yield-row">
                    <dt>{copy.maturity(months)}</dt>
                    {@render yieldAmount(current.bp[i], copy.nominal)}
                    {@render yieldAmount(real.primary?.bp[i], copy.tips)}
                    {@render yieldAmount(real.primary?.compensationBp[i], copy.compensation)}
                  </div>
                {/each}
              </dl>
            </div>
          </section>
        {/if}
        <section class="spreads" aria-labelledby="spread-heading">
          <h2 id="spread-heading">{copy.spreads}</h2>
          <p class="help">{copy.spreadRule}</p>
          <p class="help" aria-live="polite">
            {#if earlier}
              {copy.delta}:
              <span class="operation"><time datetime={later.date}>{date(later.date)}</time> −
                <time datetime={earlier.date}>{date(earlier.date)}</time></span>
            {/if}
          </p>
          <dl>
            {#each spreads as { shortMonths, bp, earlierBp, changeBp }}
              <div class="spread">
                <dt>{copy.maturity(120)} − {copy.maturity(shortMonths)}</dt>
                <dd>
                  {#if earlier && earlierBp !== undefined}
                    <span><time datetime={earlier.date}>{date(earlier.date)}</time> <strong>{signedBp(earlierBp)} {copy.bp}</strong></span>
                  {/if}
                  <span><time datetime={later.date}>{date(later.date)}</time> <strong>{signedBp(bp)} {copy.bp}</strong></span>
                  {#if changeBp !== undefined}
                    <span>{t.change} <strong>{signedBp(changeBp)} {copy.bp}</strong></span>
                  {/if}
                </dd>
              </div>
            {/each}
          </dl>
        </section>
      </section>
      <aside>
        <div class="between">
          <h2>{copy.maturities}</h2>
          <div class="table-dates">
            <time datetime={current.date}>{date(current.date)}</time>
            {#if comparison}<time class="compared" datetime={comparison.date}>{date(comparison.date)}</time>{/if}
          </div>
        </div>
        <table>
          <caption class="sr">{copy.maturities} · {date(current.date)}</caption>
          <thead>
            <tr><th>{copy.term}</th><th>{copy.trend}</th><th>{copy.yield}</th>{#if changesBp}<th>{copy.delta}</th>{/if}</tr>
          </thead>
          <tbody>
            {#each maturityMonths as months, i}
              <tr class:marked={at === i}>
                <th scope="row">
                  {#if ready}
                    <button aria-pressed={selected === i} onclick={() => choose(i)}>{copy.maturity(months)}</button>
                  {:else}{copy.maturity(months)}{/if}
                </th>
                <td>
                  <svg width="91" height="24" viewBox="-3 0 91 24" aria-hidden="true">
                    <polyline points={trend[i]} fill="none" stroke="currentColor" stroke-width="1.7" />
                    <path d="M{trendX(session)} 0v24" stroke="var(--violet)" />
                  </svg>
                </td>
                <td>
                  {#if comparison}<span class="sr">{date(current.date)}: </span>{/if}{rate(current.bp[i])}
                  {#if comparison}
                    <span class="compared"><span class="sr">{date(comparison.date)}: </span>{rate(comparison.bp[i])}</span>
                  {/if}
                </td>
                {#if changesBp}<td>{signedBp(changesBp[i])}</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
        <p class="help">{copy.smallCharts}</p>
      </aside>
    </div>
    {#if ready}
      <Consultation questions={[{
        icon: 'table',
        title: lang === 'es' ? 'Liquidez bancaria' : 'Bank liquidity',
        question: lang === 'es'
          ? '¿Cómo ha cambiado el exceso de liquidez de los bancos de la eurozona?'
          : 'How has excess liquidity changed at euro area banks?',
        context: lang === 'es' ? 'BCE · Saldos diarios y €STR' : 'ECB · Daily balances and €STR',
        load: () => import('./BankLiquidity.svelte')
      }, {
        icon: 'chart',
        title: lang === 'es' ? 'Crédito en dólares' : 'Dollar credit',
        question: lang === 'es'
          ? '¿Cómo ha cambiado el crédito en dólares a prestatarios no bancarios fuera de Estados Unidos?'
          : 'How has dollar credit to non-bank borrowers outside the United States changed?',
        context: lang === 'es' ? 'BIS · Saldos trimestrales' : 'BIS · Quarterly balances',
        load: () => import('./DollarCredit.svelte')
      }]} />
    {/if}
    <p class="help">{t.source}: <a href={treasurySource('nominal', latestYear)}>{copy.source} <Icon name="link" size={14} /></a> ·
      <a href={treasurySource('real', latestYear)}>{copy.realSource} <Icon name="link" size={14} /></a>. {copy.credit}</p>
    <SourceDetails>
      <p><time datetime={dates[0]}>{date(dates[0])}</time> – <time datetime={treasuryThrough}>{date(treasuryThrough)}</time> ·
        {copy.coverage(curves.length, maturityMonths.length, commonMaturities.length)}.</p>
      <p><strong>{t.sourceDetails.release}</strong> {copy.releaseTiming}</p>
      <p><strong>{lang === 'es' ? 'Acceso a la fuente:' : 'Source accessed:'}</strong>
        <time datetime={treasuryAccessed}>{date(treasuryAccessed)}</time>.
        {lang === 'es' ? 'No es una fecha de publicación.' : 'This is not a release date.'}</p>
      {#each earlierYears as year}
        <p><a href={treasurySource('nominal', year)}>{copy.nominal} · {year}</a> ·
          <a href={treasurySource('real', year)}>{copy.tips} · {year}</a></p>
      {/each}
      <p><a href="https://catalog.data.gov/dataset/interest-rate-statistics-daily-treasury-yield-curve-rates">CC0 1.0 · 015-DO-020</a> ·
        <a href="https://catalog.data.gov/dataset/daily-treasury-real-yield-curve-rates">CC0 1.0 · 015-DO-036</a>.
        {lang === 'es'
          ? 'CC0 cubre solo estas curvas nominal y real; no se extiende al TIC ni al contenido del sitio del Tesoro.'
          : 'CC0 covers these nominal and real yield curves only; it does not extend to TIC or the Treasury website content.'}</p>
    </SourceDetails>
    <noscript><details><summary>{copy.methodTitle}</summary>{@render yieldMethod()}</details></noscript>
  </main>
  <dialog {@attach dismissOnBackdrop} bind:this={method} aria-labelledby="cmt-method">
    <div class="between">
      <h2 id="cmt-method">{copy.methodTitle}</h2>
      <button aria-label={t.close} onclick={() => method.close()}><Icon name="close" /></button>
    </div>
    {@render yieldMethod()}
  </dialog>
</Site>

<style>
  .change { color: var(--violet); }
  .legend { margin-top: 26px; padding-bottom: 14px; border-bottom: 1px solid var(--hair); flex-wrap: wrap; gap: 6px 16px; }
  .date-stroke { flex-shrink: 0; }
  .date-stroke::before { content: none; }
  .series-key { display: flex; flex-wrap: wrap; gap: 6px 16px; }
  .series-marker { flex: 0 0 7px; height: 7px; border-radius: 50%; background: currentColor; }
  .diamond { border-radius: 0; transform: rotate(45deg); }
  time { color: var(--muted); font-size: .84rem; font-weight: 650; }
  .comparison { display: flex; margin-top: 18px; }
  .yield-reading, .spreads { margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--hair); }
  .yield-reading { container: yield-reading / inline-size; }
  .yield-rows { --columns: minmax(0, 1fr) minmax(0, max-content); }
  .yield-rows.three-values { --columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr)); }
  .yield-head, .yield-row { display: grid; grid-template-columns: var(--columns); align-items: baseline; gap: 2px 8px; }
  .yield-head { color: var(--muted); font-size: .84rem; font-weight: 650; text-align: right; margin-top: 6px; overflow-wrap: anywhere; }
  .first-value { grid-column: 2; }
  .yield-rows dl { margin: 0; }
  .yield-row { padding: 6px 0; border-bottom: 1px solid var(--hair); font-size: .9rem; }
  .yield-row dd { margin: 0; text-align: right; font-weight: 750; }
  .yield-reading .help { margin-top: 8px; }
  @container yield-reading (width < 27rem) {
    .yield-rows.three-values { --columns: repeat(3, minmax(0, 1fr)); }
    .three-values .yield-row dt { grid-column: 1 / -1; }
    .three-values .first-value { grid-column: 1; }
  }
  @container yield-reading (width < 12rem) {
    .yield-rows, .yield-rows.three-values { --columns: minmax(0, 1fr); }
    .yield-head { display: none; }
    .yield-row dd { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; }
    .yield-cell-label { position: static; width: auto; height: auto; overflow: visible; clip-path: none; white-space: normal;
      text-align: left; color: var(--muted); font-size: .84rem; font-weight: 650; }
    .yield-row .amount { margin-inline-start: auto; }
  }
  .operation { display: inline-block; }
  dl { margin: 10px 0 0; }
  .spread { padding: 8px 0; border-bottom: 1px solid var(--hair); }
  dt { font-weight: 750; }
  .spread dd { display: flex; flex-wrap: wrap; gap: 2px 20px; margin: 3px 0 0; font-size: .84rem; }
  .spread dd span { display: flex; gap: 6px; align-items: baseline; }
  aside { container: maturities / inline-size; }
  .table-dates { text-align: right; }
  .compared { display: block; color: var(--violet); font-size: .82rem; }
  th, td { padding: 0 8px; height: 38px; }
  th:nth-child(2), td:nth-child(2) { text-align: center; }
  td { font-weight: 750; }
  tr { position: relative; }
  th button { min-height: 37px; }
  th button::after { content: ''; position: absolute; inset: 0; }
  tbody tr:hover { background: var(--tint); }
  tr.marked { color: var(--violet); background: color-mix(in srgb, var(--violet) 7%, transparent); box-shadow: inset 3px 0 var(--violet); }
  td svg { color: var(--jade); vertical-align: middle; }
  aside .help { margin-top: 12px; }
  main > .help { margin-top: 26px; }
  @container maturities (width < 23rem) {
    td svg { width: 62px; }
    th, td { padding-inline: 4px; }
  }
  @container maturities (width < 18rem) {
    th:nth-child(2), td:nth-child(2), aside .help { display: none; }
    th, th button { white-space: normal; }
    th button { text-align: left; }
    th, td { padding-block: 6px; }
    thead th { vertical-align: bottom; }
  }
</style>
