<script lang="ts">
  import { ui } from '../../../lib/i18n.ts';
  import { withCurrency, type Pair } from '../../../lib/view.ts';
  import CurrencySelect from './CurrencySelect.svelte';
  import Icon from '../../../lib/Icon.svelte';

  let { pair, onchange }: { pair: Pair; onchange: (next: Pair) => void } = $props();
  const { t } = $derived(ui());
</script>

<div class="pickers">
  <CurrencySelect compact value={pair.from} label={t.fromCurrency} onchange={code => onchange(withCurrency(pair, 'from', code))} />
  <button class="swap" aria-label={t.swap} onclick={() => onchange({ from: pair.to, to: pair.from })}>
    <Icon name="swap" size={20} />
  </button>
  <CurrencySelect compact value={pair.to} label={t.toCurrency} onchange={code => onchange(withCurrency(pair, 'to', code))} />
</div>
