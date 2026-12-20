<script lang="ts">
  import { tick } from 'svelte';
  import type { Session } from '../../../lib/ecb.ts';
  import { exchange, type Currency } from '../../../lib/fx.ts';
  import { liquidation, purchaseSession } from '../../../lib/investment.ts';
  import { currencyPlaces } from '../../../lib/money.ts';
  import { ui } from '../../../lib/i18n.ts';
  import { withCurrency, type Pair } from '../../../lib/view.ts';
  import ReadingDialog from './ReadingDialog.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import CurrencySelect from './CurrencySelect.svelte';
  import DatePicker from './DatePicker.svelte';

  let { sessions, days, onclose }: {
    sessions: Session[]; days: string[]; onclose: () => void;
  } = $props();
  let pair = $state.raw<Pair>({ from: 'USD', to: 'EUR' });
  const { t, date, price, locale } = $derived(ui());
  const { from: asset, to: settlement } = $derived(pair);
  const amountHint = $props.id();
  const places = $derived(currencyPlaces(settlement));
  const money = $derived({
    style: 'currency', currency: settlement, useGrouping: 'always',
    currencyDisplay: settlement === 'EUR' ? 'symbol' : 'code'
  } as const);
  const value = $derived(new Intl.NumberFormat(locale, money));
  const signed = $derived(new Intl.NumberFormat(locale, { ...money, signDisplay: 'exceptZero' }));
  const percent = $derived(new Intl.NumberFormat(locale, {
    style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
  }));
  let purchase = $state<HTMLButtonElement>();
  let picker: DatePicker;
  let summary = $state<HTMLElement>();
  let proceeds = $state<HTMLElement>();
  let entry = $state.raw<{ requested: string; session: Session }>();
  let initial = $state('');
  let current = $state('');
  let submitted = $state(false);

  // Use the full verified edition, not the chart's selected pair or cursor.
  const latest = $derived(sessions.at(-1)!);
  const purchaseDate = $derived(entry ? date(entry.requested) : t.chooseDate);
  const dateError = $derived(t.purchaseError(date(days[0]), date(latest.date)));

  function preview(requested: string) {
    const index = purchaseSession(days, requested);
    if (index === null || sessions[index]?.date !== days[index]) return { error: dateError };
    const day = sessions[index];
    return {
      summary: requested === day.date ? date(requested) : t.previousRate(date(requested), date(day.date)),
      apply() {
        if (entry?.requested === requested) return;
        entry = { requested, session: day };
        submitted = false;
      }
    };
  }

  function changeAsset(code: Currency) {
    if (code === asset) return;
    pair = withCurrency(pair, 'from', code);
    initial = current = '';
    submitted = false;
  }

  const rate = ({ quotes }: Session) => ({
    assetPerEuro: quotes[asset], settlementPerEuro: quotes[settlement]
  });
  const result = $derived.by(() => submitted && entry
    ? liquidation(initial, current, rate(entry.session), rate(latest))
    : null);

  async function calculate(event: SubmitEvent) {
    event.preventDefault();
    submitted = true;
    await tick();
    // The full breakdown can be taller than the dialog. Reveal the sale, not its midpoint.
    summary?.focus({ preventScroll: true });
    proceeds?.scrollIntoView({ block: 'center' });
  }
</script>

{#snippet figure(format: Intl.NumberFormat, amount: `${number}`)}
  {#each format.formatToParts(amount) as part}
    {part.type === 'minusSign' ? '−' : part.value}{#if part.type === 'group' || part.type === 'literal'}<wbr />{/if}
  {/each}
{/snippet}

<ReadingDialog title={t.saleQuestion} {onclose} initialFocus={purchase}>
  <p>{t.saleReference(date(latest.date))}</p>
  <form class="investment" method="dialog" autocomplete="off" novalidate onsubmit={calculate}
    oninput={e => { if (e.target instanceof HTMLInputElement) submitted = false; }}>
    <label>{t.purchased}
      <button class="purchase" type="button" aria-haspopup="dialog" aria-label="{t.purchased}: {purchaseDate}"
        bind:this={purchase} onclick={() => picker.open()}>
        {purchaseDate} <Icon name="calendar" size={17} />
      </button>
    </label>
    <label>{t.investmentCurrency}
      <CurrencySelect label={t.investmentCurrency} value={asset} describedBy={amountHint} onchange={changeAsset} />
    </label>
    <label>{t.settlementCurrency}
      <CurrencySelect label={t.settlementCurrency} value={settlement} exclude={asset}
        onchange={code => pair = withCurrency(pair, 'to', code)} />
    </label>
    <small id={amountHint}>{t.resetAmounts}</small>
    <label>{t.initialInvestment(asset)}<input inputmode="decimal" required bind:value={initial} /></label>
    <label>{t.currentValue(asset)}<input inputmode="decimal" required bind:value={current} /></label>
    {#if submitted && !result}
      <p role="alert">{entry ? t.amountError : dateError}</p>
    {/if}
    <button class="solid" type="submit">{t.calculate}</button>
  </form>
  <DatePicker bind:this={picker} min={days[0]} max={latest.date} start={entry?.requested ?? ''} label={t.purchased} {preview} />
  {#if result && entry}
    {@const session = entry.session}
    <section aria-labelledby="proceeds" tabindex="-1" bind:this={summary}>
      <div class="proceeds" aria-live="polite">
        <h3 id="proceeds">{t.proceeds}</h3>
        <strong bind:this={proceeds}>{@render figure(value, result.amount('proceeds', places))}</strong>
        <b class:gain={result.gain > 0} class:loss={result.gain < 0}>
          {t.totalGain}: <span>{@render figure(signed, result.amount('gain', places))}</span>
          <span>({@render figure(percent, result.returnRate)})</span>
        </b>
      </div>
      {#if entry.requested !== session.date}<p>{t.previousRate(date(entry.requested), date(session.date))}</p>{/if}
      <dl>
        <div><dt>{t.entry} · {date(session.date)}</dt><dd>1 {asset} = {price(exchange(session.quotes, asset, settlement))} {settlement}</dd></div>
        <div><dt>{t.exit} · {date(latest.date)}</dt><dd>1 {asset} = {price(exchange(latest.quotes, asset, settlement))} {settlement}</dd></div>
        <div><dt>{t.initialCost}</dt><dd>{@render figure(value, result.amount('cost', places))}</dd></div>
        <div><dt>{t.constantValue}</dt><dd>{@render figure(value, result.amount('constant', places))}</dd></div>
        <div><dt>{t.assetGain}</dt><dd>{@render figure(signed, result.amount('assetGain', places))}</dd></div>
        <div class="currency"><dt>{t.currencyEffect}</dt>
          <dd class:gain={result.currencyEffect > 0} class:loss={result.currencyEffect < 0}>{@render figure(signed, result.amount('currencyEffect', places))}</dd>
        </div>
        <div><dt>{t.breakEven(asset)}</dt><dd>{@render figure(percent, result.breakEvenRate)}</dd></div>
      </dl>
      <p>{t.fxExplanation}</p>
    </section>
  {/if}
  <p class="note">{t.saleLimits}</p>
</ReadingDialog>

<style>
  :global(dialog.consultation):has(> .investment) { width: 560px; }
  p { color: var(--muted); font-size: .88rem; line-height: 1.55; margin: 8px 0 16px; }
  form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 14px; }
  form > :is(label:first-child, button, p, small) { grid-column: 1 / -1; }
  small { color: var(--muted); font-size: .8rem; }
  label { font-weight: 700; font-size: .86rem; min-width: 0; }
  .purchase { justify-content: space-between; }
  label :global(.picker) { margin-top: 5px; }
  input, .purchase { width: 100%; min-width: 0; min-height: 44px; margin-top: 5px; padding: 0 10px; font-size: 1rem; border: 1px solid var(--axis); border-radius: 8px; background: var(--surface); }
  [role=alert] { color: var(--fall); margin: 0; }
  section { margin-top: 18px; border-radius: 12px; overflow-wrap: anywhere; }
  .proceeds { container-type: inline-size; background: var(--tint); border-radius: 12px; padding: 14px 18px; }
  h3, b { font-size: .9rem; margin: 0; }
  b span { display: inline-block; max-width: 100%; vertical-align: top; }
  strong { display: block; font-size: clamp(1rem, 13cqi, 1.8rem); letter-spacing: -.04em; }
  dl { font-size: .87rem; }
  dl div { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; border-bottom: 1px solid var(--hair); padding: 8px 0; }
  dd { margin-left: auto; font-weight: 750; }
  .currency { font-weight: 750; }
  .note { margin: 14px 0 0; font-size: .8rem; }
</style>
