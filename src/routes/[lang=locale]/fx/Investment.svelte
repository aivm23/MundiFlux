<script lang="ts">
  import { tick } from 'svelte';
  import type { Session } from '../../../lib/ecb.ts';
  import { exchange, type Currency } from '../../../lib/fx.ts';
  import { liquidation, purchaseSession } from '../../../lib/investment.ts';
  import { currencyPlaces } from '../../../lib/money.ts';
  import { ui } from '../../../lib/i18n.ts';
  import { dismissOnBackdrop } from './dismissOnBackdrop.ts';
  import Icon from '../../../lib/Icon.svelte';
  import CurrencySelect from './CurrencySelect.svelte';
  import DatePicker from './DatePicker.svelte';

  let { sessions, days }: { sessions: Session[]; days: string[] } = $props();
  const { t, date, price, locale } = $derived(ui());
  let reference = $state<Currency>('EUR');
  const places = $derived(currencyPlaces(reference));
  const money = $derived({
    style: 'currency', currency: reference, useGrouping: 'always',
    currencyDisplay: reference === 'EUR' ? 'symbol' : 'code'
  } as const);
  const value = $derived(new Intl.NumberFormat(locale, money));
  const signed = $derived(new Intl.NumberFormat(locale, { ...money, signDisplay: 'exceptZero' }));
  const percent = $derived(new Intl.NumberFormat(locale, {
    style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
  }));
  const delta = (value: `${number}`) => signed.format(value).replace('-', '−');
  const change = (value: `${number}`) => percent.format(value).replace('-', '−');
  let dialog: HTMLDialogElement;
  let purchase: HTMLButtonElement;
  let picker: DatePicker;
  let summary = $state<HTMLElement>();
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

  const rate = ({ quotes }: Session) => ({ usdPerEuro: quotes.USD, referencePerEuro: quotes[reference] });
  const result = $derived.by(() => submitted && entry
    ? liquidation(initial, current, rate(entry.session), rate(latest))
    : null);

  async function calculate(event: SubmitEvent) {
    event.preventDefault();
    submitted = true;
    await tick();
    summary?.focus();
  }

  export function open() {
    dialog.showModal();
    purchase.focus();
  }

  function clear() {
    reference = 'EUR';
    entry = undefined;
    initial = current = '';
    submitted = false;
  }
</script>

<button class="launch" aria-haspopup="dialog" onclick={open}>
  <Icon name="chart" />{t.investment}
</button>

<dialog {@attach dismissOnBackdrop} class="consultation" bind:this={dialog} aria-labelledby="investment-title" onclose={clear}>
  <div class="between">
    <h2 id="investment-title">{t.saleQuestion}</h2>
    <button aria-label={t.close} onclick={() => dialog.close()}><Icon name="close" /></button>
  </div>
  <p>{t.saleReference(date(latest.date))}</p>
  <form method="dialog" autocomplete="off" novalidate onsubmit={calculate}
    oninput={e => { if (e.target instanceof HTMLInputElement) submitted = false; }}>
    <label>{t.purchased}
      <button class="purchase" type="button" aria-haspopup="dialog" aria-label="{t.purchased}: {purchaseDate}"
        bind:this={purchase} onclick={() => picker.open()}>
        {purchaseDate} <Icon name="calendar" size={17} />
      </button>
    </label>
    <label>{t.referenceCurrency}
      <CurrencySelect label={t.referenceCurrency} value={reference} onchange={code => reference = code} />
    </label>
    <label>{t.initialUSD}<input inputmode="decimal" required bind:value={initial} /></label>
    <label>{t.currentUSD}<input inputmode="decimal" required bind:value={current} /></label>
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
        <strong>{value.format(result.amount('proceeds', places))}</strong>
        <b class:gain={result.gain > 0} class:loss={result.gain < 0}>
          {t.totalGain}: {delta(result.amount('gain', places))} ({change(result.returnRate)})
        </b>
      </div>
      {#if entry.requested !== session.date}<p>{t.previousRate(date(entry.requested), date(session.date))}</p>{/if}
      <dl>
        <div><dt>{t.entry} · {date(session.date)}</dt><dd>1 USD = {price(exchange(session.quotes, 'USD', reference))} {reference}</dd></div>
        <div><dt>{t.exit} · {date(latest.date)}</dt><dd>1 USD = {price(exchange(latest.quotes, 'USD', reference))} {reference}</dd></div>
        <div><dt>{t.initialCost}</dt><dd>{value.format(result.amount('cost', places))}</dd></div>
        <div><dt>{t.constantValue}</dt><dd>{value.format(result.amount('constant', places))}</dd></div>
        <div><dt>{t.assetGain}</dt><dd>{delta(result.amount('assetGain', places))}</dd></div>
        <div class="currency"><dt>{t.currencyEffect}</dt>
          <dd class:gain={result.currencyEffect > 0} class:loss={result.currencyEffect < 0}>{delta(result.amount('currencyEffect', places))}</dd>
        </div>
        <div><dt>{t.breakEven}</dt><dd>{change(result.breakEvenRate)}</dd></div>
      </dl>
      <p>{t.fxExplanation}</p>
    </section>
  {/if}
  <p class="note">{t.saleLimits}</p>
</dialog>

<style>
  .launch { min-height: 44px; padding: 0 14px; border-radius: 10px; background: var(--tint); color: var(--violet); font-size: .87rem; }
  @media (max-width: 410px) {
    .launch { padding-inline: 10px; font-size: .8rem; }
  }
  .launch:hover { text-decoration: underline; text-underline-offset: 3px; }
  dialog { width: 560px; }
  p { color: var(--muted); font-size: .88rem; line-height: 1.55; margin: 8px 0 16px; }
  form { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  form > :is(button, p) { grid-column: 1 / -1; }
  label { font-weight: 700; font-size: .86rem; min-width: 0; }
  .purchase { justify-content: space-between; }
  label :global(.picker) { margin-top: 5px; }
  input, .purchase { width: 100%; min-width: 0; min-height: 44px; margin-top: 5px; padding: 0 10px; font-size: 1rem; border: 1px solid var(--axis); border-radius: 8px; background: var(--surface); }
  [role=alert] { color: var(--fall); margin: 0; }
  section { scroll-margin-top: 76px; margin-top: 18px; border-radius: 12px; overflow-wrap: anywhere; }
  .proceeds { background: var(--tint); border-radius: 12px; padding: 14px 18px; }
  h3, b { font-size: .9rem; margin: 0; }
  strong { display: block; font-size: 1.8rem; letter-spacing: -.04em; }
  dl { font-size: .87rem; }
  dl div { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; border-bottom: 1px solid var(--hair); padding: 8px 0; }
  dd { margin-left: auto; font-weight: 750; }
  .currency { font-weight: 750; }
  .note { margin: 14px 0 0; font-size: .8rem; }
  @media (max-width: 520px) { form { grid-template-columns: 1fr; } }
</style>
