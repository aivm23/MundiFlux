<script lang="ts">
  import { source as ecb } from '../../../lib/ecb.ts';
  import { euroBaskets } from '../../../lib/euro-baskets.ts';
  import { eurSek, eurSekChange as result } from '../../../lib/eurostat.ts';
  import Flag from '../../../lib/Flag.svelte';
  import { ui } from '../../../lib/i18n.ts';

  const { t, locale, date, change, index } = $derived(ui());
  const copy = $derived(t.prices);
  const { mf11, bis } = euroBaskets;
  const months = eurSek.fx.map(row => new Date(row.month));
  const period = $derived(new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }));
  const month = $derived(new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }));
  const rate = $derived(new Intl.NumberFormat(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 }));
</script>

{#if result}
  {@const captured = result.availableAt.toISOString()}
  {@const maximum = Math.max(result.nominal, result.real)}
  <div class="bilateral">
    <div class="period">{period.formatRange(months[0], months[1])} · {copy.average}</div>
    <div class="quote-line">
      <span><Flag code="EUR" size={18} />1 EUR</span>
      <strong>{rate.format(eurSek.fx[0].level)} → {rate.format(eurSek.fx[1].level)} SEK<Flag code="SEK" size={18} /></strong>
    </div>
    <dl>
      {#each [{ label: copy.nominal, value: result.nominal }, { label: copy.real, value: result.real }] as { label, value }}
        <dt>{label}</dt>
        <dd>
          <svg aria-hidden="true" viewBox="0 0 100 12" preserveAspectRatio="none">
            <path d="M0 6H100" stroke="var(--hair)" />
            <rect y="1" width={100 * value / maximum} height="10" rx="1" />
          </svg>
          {change(1 + value)}
        </dd>
      {/each}
    </dl>
    <p>{copy.explanation}</p>
    <table>
      <caption>{copy.hicp} · 2025 = 100</caption>
      <thead>
        <tr>
          <th scope="col">{copy.area}</th>
          {#each months as day}<th scope="col">{month.format(day)}</th>{/each}
          <th scope="col">{copy.variation}</th>
        </tr>
      </thead>
      <tbody>
        {#each [
          { area: copy.euroArea, levels: eurSek.domesticCpi, inflation: result.domesticInflation },
          { area: copy.sweden, levels: eurSek.partnerCpi, inflation: result.partnerInflation }
        ] as row}
          <tr>
            <th scope="row">{row.area}</th>
            {#each row.levels as rowLevel}<td>{index(rowLevel.level)}</td>{/each}
            <td>{change(1 + row.inflation)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <table class="benchmarks">
      <caption>{copy.comparison}</caption>
      <thead>
        <tr>
          <th scope="col">{copy.benchmark}</th>
          <th scope="col">{copy.nominal}</th>
          <th scope="col">{copy.real}</th>
        </tr>
      </thead>
      <tbody>
        <tr><th scope="row">EUR/SEK</th><td>{change(1 + result.nominal)}</td><td>{change(1 + result.real)}</td></tr>
        <tr><th scope="row">MF11</th><td>{change(mf11.factor)}</td><td class="absent">{copy.notCalculated}</td></tr>
        <tr><th scope="row">BIS</th><td>{change(bis.nominal)}</td><td>{change(bis.real)}</td></tr>
      </tbody>
    </table>
    <p>{copy.contrast}</p>
    <details>
      <summary>{copy.method}</summary>
      <p>{copy.inputs}</p>
      <p>{copy.adjustment}</p>
      <p>{copy.scope}</p>
      <p>{copy.revisions} <a href="https://ec.europa.eu/eurostat/help/copyright-notice">{copy.terms}</a></p>
      <p>{copy.mf11}<br />
        <a href={ecb}>{copy.ecb}</a> · {copy.cutoff} <time datetime={mf11.cutoff}>{date(mf11.cutoff)}</time>
      </p>
      <p>{t.effective.scope} {t.effective.basket} {t.effective.credit}<br />
        <a href={bis.source}>BIS</a> · {copy.captured} <time datetime={bis.capturedAt}>{date(bis.capturedAt)}</time> ·
        <a href="https://data.bis.org/help/legal">{t.effective.terms}</a>
      </p>
    </details>
    <div class="credit">
      Eurostat · <a href="https://ec.europa.eu/eurostat/databrowser/view/ert_bil_eur_m/default/table?lang=en">{copy.rates}</a> ·
      <a href="https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table?lang=en">{copy.index}</a>
      <br />{copy.captured} <time datetime={captured}>{date(captured)}</time> · {copy.credit}
    </div>
  </div>
{:else}
  <p role="alert">{copy.unavailable}</p>
{/if}

<style>
  :global(dialog.consultation):has(.bilateral) { width: min(620px, 94vw); }
  .bilateral { container-type: inline-size; font-size: .94rem; }
  .period, .credit { color: var(--muted); font-size: .85rem; }
  .period::first-letter { text-transform: uppercase; }
  .quote-line, .quote-line span, .quote-line strong { display: flex; align-items: center; gap: 8px; }
  .quote-line { flex-wrap: wrap; margin-top: 20px; justify-content: space-between; font-weight: 750; }
  .quote-line strong { font-size: clamp(1rem, 4.5cqi, 1.36rem); letter-spacing: -.03em; }
  dl { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 8px 14px; font-weight: 700; }
  dd { margin: 0; display: grid; grid-template-columns: 1fr 5.5rem; align-items: center; text-align: right; font-size: 1.15rem; }
  svg { width: 100%; min-width: 0; height: 12px; fill: var(--jade); }
  dd:last-child svg { fill: var(--violet); }
  caption { text-align: left; white-space: normal; font-size: .86rem; font-weight: 750; }
  th, td { padding-inline: 2px; }
  td:last-child, .benchmarks td { font-weight: 750; }
  .benchmarks { margin-top: 22px; }
  .benchmarks .absent { color: var(--muted); font-size: .9em; font-weight: 500; white-space: normal; }
  summary { padding-block: 12px; color: var(--violet); cursor: pointer; font-weight: 700; }
  details p { margin: 0 0 12px; }
  .credit { line-height: 1.8; }
  @container (width < 350px) {
    .quote-line, .quote-line span, .quote-line strong { gap: 4px; }
    .quote-line { font-size: .85rem; }
    table { font-size: .8rem; }
    th { white-space: normal; }
  }
</style>
