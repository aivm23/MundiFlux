<script lang="ts">
  import { currencies, type Currency } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';

  let { value, label, compact = false, exclude, describedBy, onchange }: {
    value: Currency; label: string; compact?: boolean; exclude?: Currency;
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
    {#each currencies.filter(code => code !== exclude) as code (code)}
      <option value={code}>
        <Flag {code} size={20} />
        <span class="selected-label"><b>{code}</b> <span>{names.of(code)}</span></span>
      </option>
    {/each}
  </select>
</span>

<style>
  .picker {
    /* Keep WebKit's native option widths inside the trigger after a nested dialog closes. */
    position: relative; overflow: clip; display: flex; align-items: center; gap: 8px;
    max-width: 100%; min-height: 46px; padding: 5px 10px; font-size: 1rem;
    color: var(--ink); border: 1px solid var(--axis); border-radius: 8px; background: var(--surface);
  }
  .compact { gap: 7px; padding: 3px 8px; border-color: var(--hair); background: var(--raised); }
  .selected-label { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 8px; flex: 1; min-width: 0; }
  b { font-weight: 780; }
  .compact > .selected-label b { font-size: 1.48rem; letter-spacing: -.03em; }
  .picker > .selected-label span { color: var(--muted); font-size: .85rem; font-weight: 550; overflow-wrap: anywhere; }
  .picker > :global(svg:last-of-type) { color: var(--violet); flex: none; }
  .picker:hover, .picker:focus-within { border-color: var(--violet); }
  select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  @media (width <= 410px) {
    .compact { gap: 4px; padding-inline: 5px; }
    .compact > .selected-label b { font-size: 1.32rem; }
  }
  @supports (appearance: base-select) {
    select, select::picker(select) { appearance: base-select; }
    select::picker(select) {
      width: min(20rem, 94vw); margin-block: 5px;
      padding: 5px; border: 1px solid var(--hair); border-radius: 12px;
      font: inherit; font-size: .92rem; font-weight: 550; line-height: 1.35;
      color: var(--ink); background: var(--raised); box-shadow: 0 8px 24px #07183024;
    }
    option {
      display: grid; grid-template-columns: 20px minmax(0, 1fr) 1em; align-items: center; gap: 8px;
      min-height: 44px; padding: 6px 9px; border-radius: 7px; cursor: pointer; white-space: normal;
    }
    option b { width: 2.6em; }
    option span { overflow-wrap: anywhere; }
    option::checkmark { order: 1; color: var(--violet); font-weight: 800; }
    option:hover { background: var(--tint); }
    option:checked { background: color-mix(in srgb, var(--violet) 10%, var(--raised)); }
    option:focus-visible { outline-offset: -2px; }
  }
</style>
