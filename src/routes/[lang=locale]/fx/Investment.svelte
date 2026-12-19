<script lang="ts">
  import { tick } from 'svelte';
  import type { Session } from '../../../lib/ecb.ts';
  import { exchange } from '../../../lib/fx.ts';
  import { liquidation, purchaseSession } from '../../../lib/investment.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Icon from '../../../lib/Icon.svelte';

  let { sessions }: { sessions: Session[] } = $props();
  const { t, date, price, locale } = $derived(ui());
  const money = { style: 'currency', currency: 'EUR', useGrouping: 'always' } as const;
  const euro = $derived(new Intl.NumberFormat(locale, money));
  const signed = $derived(new Intl.NumberFormat(locale, { ...money, signDisplay: 'exceptZero' }));
  const percent = $derived(new Intl.NumberFormat(locale, {
    style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
  }));
  const delta = (value: `${number}`) => signed.format(value).replace('-', '−');
  const change = (value: `${number}`) => percent.format(value).replace('-', '−');
  let dialog: HTMLDialogElement;
  let purchase: HTMLInputElement;
  let summary = $state<HTMLElement>();
  let requested = $state('');
  let initial = $state('');
  let current = $state('');
  let submitted = $state(false);

  // Use the full verified edition, not the chart's selected pair or cursor.
  const latest = $derived(sessions.at(-1)!);
  const days = $derived(sessions.map(s => s.date));
  const session = $derived.by(() => {
    if (!submitted) return null;
    const index = purchaseSession(days, requested);
    return index === null ? null : sessions[index];
  });
  const result = $derived(session && liquidation(initial, current,
    { usdPerEuro: session.quotes.USD }, { usdPerEuro: latest.quotes.USD }));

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
    requested = initial = current = '';
    submitted = false;
  }
</script>

<button class="launch" aria-haspopup="dialog" onclick={open}>
  <Icon name="chart" />{t.investment}
</button>

<dialog bind:this={dialog} aria-labelledby="investment-title" onclose={clear}>
  <div class="between">
    <h2 id="investment-title">{t.saleQuestion}</h2>
    <button aria-label={t.close} onclick={() => dialog.close()}><Icon name="close" /></button>
  </div>
  <p>{t.saleReference(date(latest.date))}</p>
  <form method="dialog" autocomplete="off" novalidate oninput={() => submitted = false} onsubmit={calculate}>
    <label>{t.purchased}
      <input type="date" min={sessions[0].date} max={latest.date} required bind:this={purchase} bind:value={requested} />
    </label>
    <label>{t.initialUSD}<input inputmode="decimal" required bind:value={initial} /></label>
    <label>{t.currentUSD}<input inputmode="decimal" required bind:value={current} /></label>
    {#if submitted && !result}
      <p role="alert">{session === null ? t.purchaseError(date(sessions[0].date), date(latest.date)) : t.amountError}</p>
    {/if}
    <button class="solid" type="submit">{t.calculate}</button>
  </form>
  {#if result && session}
    <section aria-labelledby="proceeds" tabindex="-1" bind:this={summary}>
      <div class="proceeds">
        <h3 id="proceeds">{t.proceeds}</h3>
        <strong>{euro.format(result.amount('proceeds'))}</strong>
        <b class:gain={result.gain > 0} class:loss={result.gain < 0}>
          {t.totalGain}: {delta(result.amount('gain'))} ({change(result.returnRate)})
        </b>
      </div>
      {#if requested !== session.date}<p>{t.previousRate(date(requested), date(session.date))}</p>{/if}
      <dl>
        <div><dt>{t.entry} · {date(session.date)}</dt><dd>1 USD = {price(exchange(session.quotes, 'USD', 'EUR'))} EUR</dd></div>
        <div><dt>{t.exit} · {date(latest.date)}</dt><dd>1 USD = {price(exchange(latest.quotes, 'USD', 'EUR'))} EUR</dd></div>
        <div><dt>{t.initialEUR}</dt><dd>{euro.format(result.amount('cost'))}</dd></div>
        <div><dt>{t.constantEUR}</dt><dd>{euro.format(result.amount('constant'))}</dd></div>
        <div><dt>{t.assetGain}</dt><dd>{delta(result.amount('assetGain'))}</dd></div>
        <div class="currency"><dt>{t.currencyEffect}</dt>
          <dd class:gain={result.currencyEffect > 0} class:loss={result.currencyEffect < 0}>{delta(result.amount('currencyEffect'))}</dd>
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
  dialog { width: 560px; max-width: 94vw; max-height: 90dvh; padding: 0 clamp(16px, 4vw, 28px) 20px; }
  .between { position: sticky; top: 0; background: var(--raised); gap: 8px; padding: 16px 0 8px; }
  .between button { flex: none; }
  h2 { font-size: clamp(1.12rem, 3vw, 1.4rem); line-height: 1.2; }
  p { color: var(--muted); font-size: .88rem; line-height: 1.55; margin: 8px 0 16px; }
  form { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  form > :is(label:first-child, button, p) { grid-column: 1 / -1; }
  label { font-weight: 700; font-size: .86rem; min-width: 0; }
  input { width: 100%; min-width: 0; height: 44px; margin-top: 5px; padding: 0 10px; font-size: 1rem; border: 1px solid var(--axis); border-radius: 8px; background: var(--surface); }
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
