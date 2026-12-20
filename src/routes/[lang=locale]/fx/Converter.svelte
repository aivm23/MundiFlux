<script lang="ts">
  import type { Session } from '../../../lib/ecb.ts';
  import { exchange } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import { amountPattern, convert } from '../../../lib/money.ts';
  import type { Pair } from '../../../lib/view.ts';
  import CurrencyPair from './CurrencyPair.svelte';
  import ReadingDialog from './ReadingDialog.svelte';

  let { pair, session, onclose }: { pair: Pair; session: Session; onclose: () => void } = $props();
  const { t, date, locale, price } = $derived(ui());
  const { from, to } = $derived(pair);
  const errorId = $props.id();
  let input = $state<HTMLInputElement>();
  let amount = $state('');
  const result = $derived(convert(amount, session.quotes, from, to));
  const invalid = $derived(amount.trim() !== '' && result === null);
  const money = $derived(new Intl.NumberFormat(locale, {
    style: 'currency', currency: to, currencyDisplay: 'code', useGrouping: 'always'
  }));
</script>

<ReadingDialog title={t.converter.title} {onclose} initialFocus={input}>
  <div class="converter">
    <span class="reference">{t.converter.reference} · <time datetime={session.date}>{date(session.date)}</time></span>
    <CurrencyPair {pair} onchange={next => pair = next} />
    <label>{t.converter.amount} {from}
      <input inputmode="decimal" autocomplete="off" bind:this={input} bind:value={amount}
        aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined} />
    </label>
    {#if invalid}
      <span class="error" id={errorId} role="alert">
        {amountPattern.test(amount.trim()) ? t.converter.limit : t.converter.error}
      </span>
    {/if}
    <div class="result">
      <span>{t.converter.result}</span>
      <output aria-label={t.converter.result}>{result === null ? `— ${to}` : money.format(result).replace('\u00a0', ' ')}</output>
      <span>1 {from} = {price(exchange(session.quotes, from, to))} {to}</span>
    </div>
    <small>{t.converter.note}</small>
  </div>
</ReadingDialog>

<style>
  :global(dialog.consultation):has(> .converter) { width: 520px; }
  .converter {
    container-type: inline-size; display: grid; grid-template-columns: minmax(0, 1fr);
    gap: 18px; overflow-wrap: anywhere;
  }
  .reference, .error, small { color: var(--muted); font-size: .88rem; }
  .converter :global(.pickers) { justify-content: space-between; gap: 4px; }
  label, .result { display: grid; gap: 6px; font-weight: 700; }
  input {
    width: 100%; min-width: 0; padding: 8px 12px; background: var(--raised);
    border: 1px solid var(--muted); border-radius: 8px; font-size: 1.35rem;
  }
  input[aria-invalid=true] { border-color: var(--fall); }
  .error { margin-top: -10px; color: var(--fall); }
  .result { padding: 16px; background: var(--surface); border-radius: 10px; }
  output { font-size: 1.75rem; font-weight: 800; letter-spacing: -.03em; }
  .result span { font-size: .9rem; color: var(--muted); }
  @container (width < 16rem) {
    .converter :global(.pickers) { flex-direction: column; }
    .converter :global(.swap) { transform: rotate(90deg); }
    output { font-size: 1.35rem; }
  }
</style>
