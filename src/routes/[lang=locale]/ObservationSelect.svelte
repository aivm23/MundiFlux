<script lang="ts">
  import Icon from '../../lib/Icon.svelte';
  import { ui } from '../../lib/i18n.ts';
  import DatePicker from './fx/DatePicker.svelte';
  import './picker.css';

  let { label, value = $bindable(), dates, monthly = false, empty }: {
    label: string; value: string; dates: readonly string[]; monthly?: boolean;
    empty?: { label: string; clear: string };
  } = $props();
  const { t, date, month } = $derived(ui());
  const format = $derived(monthly ? month : date);
  const action = $derived(monthly ? t.chooseMonth : t.chooseDate);
  const display = $derived(value ? format(value) : empty?.label);
  const latest = $derived(dates.at(-1)!);
  const id = $props.id();
  let picker: DatePicker;
  let trigger: HTMLButtonElement;

  function preview(key: string) {
    if (!dates.includes(key)) return { error: t.noObservation };
    return { summary: format(key), apply: () => value = key };
  }
</script>

<div class="observation">
  <label for={id}>{label}</label>
  <div class="choices">
    <button {id} bind:this={trigger} type="button" class="picker" aria-haspopup="dialog"
      aria-label="{label}: {display}" title={action} onclick={() => picker.open()}>
      <span>{display}</span>
      <Icon name="calendar" />
    </button>
    {#if empty && value}
      <button type="button" class="clear" aria-label={empty.clear} title={empty.clear}
        onclick={() => { value = ''; trigger.focus(); }}>
        <Icon name="close" />
      </button>
    {/if}
  </div>
</div>
<DatePicker bind:this={picker} {label} {monthly} min={dates[0]} max={latest} start={value || latest} {preview} />

<style>
  .observation { min-width: 0; max-width: 100%; }
  label { display: block; margin-bottom: 4px; color: var(--muted); font-size: .84rem; font-weight: 750; }
  .choices { display: flex; gap: 6px; }
  .picker { flex: 1; min-width: 0; justify-content: space-between; text-align: start; }
  .clear { flex: none; width: 46px; min-height: 46px; border-radius: 8px; color: var(--muted); }
  .clear:hover { background: var(--tint); }
</style>
