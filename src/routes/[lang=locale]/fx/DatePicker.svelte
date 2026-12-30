<script lang="ts">
  import { ui } from '../../../lib/i18n.ts';
  import Calendar from './Calendar.svelte';
  import ReadingDialog from './ReadingDialog.svelte';

  type Preview = { error: string } | { summary: string; detail?: string; apply: () => void };
  type Fields = { label: string; end?: never } | { end: string; label?: never };

  let { min, max, start, end, label, help, monthly = false, preview }: Fields & {
    min: string; max: string; start: string; help?: string; monthly?: boolean;
    preview: (first: string, last: string) => Preview;
  } = $props();
  const { t, date, month } = $derived(ui());
  const title = $derived(label ? (monthly ? t.chooseMonth : t.chooseDate) : (monthly ? t.chooseMonths : t.choose));
  const format = $derived(monthly ? month : date);
  const type = $derived(monthly ? 'month' : 'date');
  const placeholder = $derived(monthly ? t.monthFormat : undefined);
  let draft = $state<{ first: string; last: string }>();
  const fields = $derived(end === undefined ? ['first'] as const : ['first', 'last'] as const);
  let editing = $state<'first' | 'last'>('first');

  export function open() {
    editing = 'first';
    draft = { first: start, last: end ?? '' };
  }

  function calendarValue(value: string, fallback: string) {
    // Browsers without a month control pass partial and unformatted text.
    const complete = monthly ? /^\d{4}-(0[1-9]|1[0-2])$/.test(value) : value.length === min.length;
    return complete && value >= min && value <= max ? value : fallback || max;
  }

  function pick(value: string) {
    draft![editing] = value;
  }
</script>

{#key draft}
  {#if draft}
    {@const choice = preview(draft.first, draft.last)}
    {@const active = draft[editing]}
    <ReadingDialog {title} onclose={() => draft = undefined}>
      <form class="date-editor" method="dialog" onsubmit={() => { if ('apply' in choice) choice.apply(); }}>
        <p>{t.available}: {format(min)} – {format(max)}</p>
        <div class="fields" class:monthly class:range={end !== undefined}>
          {#each fields as field}
            {@const title = field === 'first' ? label ?? t.from : t.until}
            <label class:active={editing === field}>{title}
              <input {type} {placeholder} {min} {max} required bind:value={draft[field]} onfocus={() => editing = field} />
            </label>
            <!-- Tab reaches the active calendar before the next field takes focus. -->
            {#if editing === field}
              {@const fallback = field === 'first' ? start : end}
              <div class="grid">
                <Calendar {min} {max} {monthly} {pick} value={calendarValue(active, fallback ?? '')} />
              </div>
            {/if}
          {/each}
        </div>
        <div role="status" class:invalid={'error' in choice && !!active}>
          {#if 'error' in choice}
            {choice.error}
          {:else}
            <strong>{choice.summary}</strong>
            {#if choice.detail}<span>{choice.detail}</span>{/if}
          {/if}
        </div>
        {#if help}<p>{help}</p>{/if}
        <div class="buttons">
          <button type="button" onclick={e => e.currentTarget.closest('dialog')!.close()}>{t.cancel}</button>
          <button class="solid" type="submit" disabled={'error' in choice}>{label ? t.applyDate : t.apply}</button>
        </div>
      </form>
    </ReadingDialog>
  {/if}
{/key}

<style>
  :global(dialog.consultation):has(> .date-editor) { width: 748px; }
  .date-editor { container: dates / inline-size; }
  p { margin: 4px 0 14px; font-size: .84rem; color: var(--muted); }
  .fields { display: grid; grid-template-columns: minmax(0, 1fr); column-gap: 12px; }
  .range { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid { grid-column: 1 / -1; order: 1; }
  label { display: grid; font-size: .8rem; font-weight: 700; border: 1px solid var(--hair); border-radius: 9px; padding: 6px 13px; color: var(--muted); cursor: pointer; }
  label.active { border-color: var(--violet); background: color-mix(in srgb, var(--violet) 7%, transparent); color: var(--violet); }
  input { min-width: 0; width: 100%; border: none; font-size: 1rem; font-weight: 750; padding: 0; color: var(--ink); background: transparent; cursor: text; }
  input::-webkit-calendar-picker-indicator { display: none; }
  input:focus-visible { outline: none; }
  label:has(input:focus-visible) { box-shadow: 0 0 0 2px var(--violet); }
  [role=status] { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 2px; padding: 10px 14px; background: color-mix(in srgb, var(--jade) 9%, transparent); border-left: 3px solid var(--jade); margin: 16px 0 8px; font-size: .9rem; }
  [role=status] span { color: var(--muted); }
  .invalid { border-color: var(--fall); background: var(--tint); }
  .buttons { display: flex; flex-wrap: wrap; gap: 8px 18px; justify-content: flex-end; font-size: .88rem; }
  @container dates (width < 26rem) {
    .fields.monthly { grid-template-columns: minmax(0, 1fr); row-gap: 8px; }
  }
  @container dates (width < 16rem) {
    .fields { grid-template-columns: minmax(0, 1fr); row-gap: 8px; }
  }
  @container dates (width < 11rem) {
    .fields.monthly input { font-size: .78rem; }
  }
  @media (min-width: 681px) and (max-height: 740px) {
    p { margin: 0 0 8px; }
    [role=status] { margin-top: 8px; }
  }
  @media (max-width: 680px) {
    :global(dialog.consultation):has(> .date-editor) { width: 430px; }
    .fields { column-gap: 8px; }
    label { padding: 5px 7px; }
    input { font-size: .88rem; }
    [role=status] { margin-top: 12px; font-size: .81rem; padding: 7px 10px; }
    p { font-size: .78rem; margin-bottom: 10px; }
  }
</style>
