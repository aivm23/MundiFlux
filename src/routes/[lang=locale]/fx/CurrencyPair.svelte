<script lang="ts">
  import { currencies, type Currency } from '../../../lib/fx.ts';
  import { ui } from '../../../lib/i18n.ts';
  import { withCurrency, type Pair } from '../../../lib/view.ts';
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';

  let { pair, onchange }: { pair: Pair; onchange: (next: Pair) => void } = $props();
  const { t, names } = $derived(ui());
</script>

{#snippet picker(side: keyof Pair)}
  {@const code = pair[side]}
  <div class="picker">
    <Flag {code} size={30} /><b>{code}</b><Icon name="down" />
    <select aria-label={side === 'from' ? t.fromCurrency : t.toCurrency} value={code}
      onchange={e => onchange(withCurrency(pair, side, e.currentTarget.value as Currency))}>
      {#each currencies as c}<option value={c}>{c} · {names.of(c)}</option>{/each}
    </select>
  </div>
{/snippet}

<div class="pickers">
  {@render picker('from')}
  <button class="swap" aria-label={t.swap} onclick={() => onchange({ from: pair.to, to: pair.from })}>
    <Icon name="swap" size={20} />
  </button>
  {@render picker('to')}
</div>
