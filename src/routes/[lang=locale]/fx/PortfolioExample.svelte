<script lang="ts">
  import { portfolioImpact } from '../../../lib/exposure.ts';
  import { liquidation } from '../../../lib/investment.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Flag from '../../../lib/Flag.svelte';

  const { t, locale, change } = $derived(ui());
  const points = $derived(new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero'
  }));
  const percent = $derived(new Intl.NumberFormat(locale, {
    style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero'
  }));
  const euros = $derived(new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }));

  // Fixed examples in EUR per unit of foreign currency, independent of the selected ECB session.
  const asset = liquidation(60, 66, 1, 0.80)!;
  const scenarios = ([
    { code: 'EUR', cash: liquidation(40, 40, 1, 1)! },
    { code: 'CHF', cash: liquidation(44, 44, 40 / 44, 50 / 44)! }
  ] as const).map(({ code, cash }) => ({
    code,
    balance: asset.proceeds + cash.proceeds,
    impact: portfolioImpact([{ weight: 0.6, sale: asset }, { weight: 0.4, sale: cash }])!
  }));
</script>

{#snippet contribution(value: number)}
  <td class:gain={value > 0} class:loss={value < 0}>
    {points.format(value * 100).replace('-', '−')} pp
    <svg aria-hidden="true" viewBox="-15 0 30 10" preserveAspectRatio="none">
      <rect y="2" height="6" x="-15" width="30" fill="var(--tint)" />
      <rect y="2" height="6" x={Math.min(0, value * 100)} width={Math.abs(value * 100)} fill="currentColor" />
      <path d="M0 0V10" stroke="var(--axis)" vector-effect="non-scaling-stroke" />
    </svg>
  </td>
{/snippet}

<section aria-labelledby="cash-title">
  <div>
    <p class="eyebrow">{t.portfolioExample}</p>
    <h2 id="cash-title">{t.cashQuestion}</h2>
    <p>{t.portfolioSetup}</p>
    <p>{t.assetOutcome(change(asset.factor), change(asset.breakEvenFactor))}</p>
    <p>{t.cashOutcome}</p>
  </div>
  <div>
    <table aria-label={t.portfolioExample}>
      <thead><tr>
        <th scope="col">{t.cash}</th>
        {#each scenarios as { code }}
          <th scope="col"><span><Flag {code} size={18} />{code}</span></th>
        {/each}
      </tr></thead>
      <tbody>
        <tr>
          <th scope="row">{t.asset}</th>
          {#each scenarios as { impact }}{@render contribution(impact.asset)}{/each}
        </tr>
        <tr>
          <th scope="row">{t.currencies}</th>
          {#each scenarios as { impact }}{@render contribution(impact.currency)}{/each}
        </tr>
        <tr class="total">
          <th scope="row">{t.portfolioReturn}</th>
          {#each scenarios as { impact }}
            <td class:gain={impact.total > 0} class:loss={impact.total < 0}>{percent.format(impact.total).replace('-', '−')}</td>
          {/each}
        </tr>
        <tr>
          <th scope="row">{t.finalValue}</th>
          {#each scenarios as { balance }}<td>{euros.format(balance)}</td>{/each}
        </tr>
      </tbody>
    </table>
    <p class="note">{t.portfolioNote}</p>
  </div>
</section>

<style>
  section { display: grid; gap: 22px; border-top: 1px solid var(--hair); padding-top: 30px; margin-top: 32px; }
  .eyebrow { color: var(--violet); font-weight: 800; font-size: .83rem; }
  h2 { margin-top: 6px; line-height: 1.25; }
  h2 ~ p, .note { margin-top: 12px; line-height: 1.6; font-size: .94rem; }
  .note { color: var(--muted); font-size: .82rem; }
  table { table-layout: fixed; font-variant-numeric: tabular-nums; }
  th, td { padding: 10px 3px; font-weight: 700; text-align: center; }
  th:first-child { text-align: left; padding-left: 0; white-space: normal; }
  thead span { display: inline-flex; align-items: center; gap: 7px; font-size: .92rem; color: var(--ink); }
  td svg { display: block; width: 90%; height: 10px; margin: 5px auto 0; }
  .total td { font-size: clamp(1.08rem, 2vw, 1.46rem); letter-spacing: -.04em; font-weight: 800; }
  @media (min-width: 940px) {
    section { grid-template-columns: 1fr 1fr; gap: 6%; align-items: center; }
  }
</style>
