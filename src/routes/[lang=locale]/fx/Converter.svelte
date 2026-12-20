<script lang="ts">
  import type { Session } from '../../../lib/ecb.ts';
  import { exchange } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import { amountPattern, convert } from '../../../lib/money.ts';
  import type { Pair } from '../../../lib/view.ts';
  import Icon from '../../../lib/Icon.svelte';
  import CurrencyPair from './CurrencyPair.svelte';
  import DatePicker from './DatePicker.svelte';
  import ReadingDialog from './ReadingDialog.svelte';

  let { pair, sessions, onclose }: {
    pair: Pair; sessions: Session[]; onclose: () => void;
  } = $props();
  const { t, date, locale, price } = $derived(ui());
  const { from, to } = $derived(pair);
  const errorId = $props.id();
  let input = $state<HTMLInputElement>();
  let amount = $state('');
  let picker: DatePicker;
  let session = $derived(sessions.at(-1)!);

  function preview(day: string) {
    const match = sessions.find(row => row.date === day);
    if (!match) return { error: t.converter.noRate };
    return { summary: date(match.date), apply: () => session = match };
  }

  const result = $derived(convert(amount, session.quotes, from, to));
  const invalid = $derived(amount.trim() !== '' && result === null);
  const money = $derived(new Intl.NumberFormat(locale, {
    style: 'currency', currency: to, currencyDisplay: 'code', useGrouping: 'always'
  }));
</script>

<ReadingDialog title={t.converter.title} {onclose} initialFocus={input}>
  <div class="converter">
    <div class="reference">
      <span>{t.converter.reference} · <time datetime={session.date}>{date(session.date)}</time></span>
      <button aria-haspopup="dialog" onclick={() => picker.open()}>
        <Icon name="calendar" size={16} />{t.converter.changeDate}
      </button>
    </div>
    <DatePicker bind:this={picker} min={sessions[0].date} max={sessions.at(-1)!.date} start={session.date} label={t.converter.date} {preview} />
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
  .reference { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 10px; }
  .reference button { color: var(--violet); min-height: 36px; }
  .reference button:hover { text-decoration: underline; text-underline-offset: 3px; }
  .converter :global(.pickers) { justify-content: space-between; gap: 4px; }
  /* WebKit can propagate the native option width after the date dialog closes. */
  .converter :global(.picker) { overflow: clip; }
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
