<script lang="ts">
  import { currencies, type Currency } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import '../picker.css';

  let { value, codes = currencies, label, compact = false, exclude, describedBy, onchange }: {
    value: Currency; codes?: readonly Currency[]; label: string; compact?: boolean; exclude?: Currency;
    describedBy?: string; onchange: (code: Currency) => void;
  } = $props();
  const { names } = $derived(ui());
</script>

<span class="picker" class:compact>
  <Flag code={value} size={compact ? 26 : 20} />
  <span class="selected-label" aria-hidden="true">
    <b>{value}</b>
    {#if !compact}<span>{names.of(value)}</span>{/if}
  </span>
  <Icon name="down" />
  <select aria-label={label} aria-describedby={describedBy} {value}
    onchange={event => onchange(event.currentTarget.value as Currency)}>
    {#each codes.filter(code => code !== exclude) as code (code)}
      <option value={code}>
        <Flag {code} size={20} />
        <span class="selected-label"><b>{code}</b> <span>{names.of(code)}</span></span>
      </option>
    {/each}
  </select>
</span>

<style>
  .compact { gap: 7px; padding: 3px 8px; border-color: var(--hair); background: var(--raised); }
  .selected-label { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 8px; flex: 1; min-width: 0; }
  b { font-weight: 780; }
  .compact > .selected-label b { font-size: 1.48rem; letter-spacing: -.03em; }
  .picker > .selected-label span { color: var(--muted); font-size: .85rem; font-weight: 550; overflow-wrap: anywhere; }
  @media (width <= 410px) {
    .compact { gap: 4px; padding-inline: 5px; }
    .compact > .selected-label b { font-size: 1.32rem; }
  }
  @supports (appearance: base-select) {
    .picker option { grid-template-columns: 20px minmax(0, 1fr) 1em; }
    option b { width: 2.6em; }
    option span { overflow-wrap: anywhere; }
  }
</style>
