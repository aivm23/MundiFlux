<script lang="ts">
  import { ui } from '../../../lib/i18n.ts';
  import Calendar from './Calendar.svelte';
  import ReadingDialog from './ReadingDialog.svelte';

  type Preview = { error: string } | { summary: string; detail?: string; apply: () => void };
  type Fields = { label: string; end?: never; monthly?: never } | { end: string; label?: never; monthly?: boolean };

  let { min, max, start, end, label, help, monthly = false, preview }: Fields & {
    min: string; max: string; start: string; help?: string;
    preview: (first: string, last: string) => Preview;
  } = $props();
  const { t, date, month } = $derived(ui());
  const format = $derived(monthly ? month : date);
  const type = $derived(monthly ? 'month' : 'date');
  const placeholder = $derived(monthly ? t.monthFormat : undefined);
  let draft = $state<{ first: string; last: string }>();
  let editingEnd = $state(false);

  export function open() {
    editingEnd = false;
    draft = { first: start, last: end ?? '' };
  }

  function calendarValue(value: string, fallback: string) {
    // Browsers without a month control pass partial and unformatted text.
    const complete = monthly ? /^\d{4}-(0[1-9]|1[0-2])$/.test(value) : value.length === min.length;
    return complete && value >= min && value <= max ? value : fallback || max;
  }

  function pick(value: string) {
    if (editingEnd) draft!.last = value;
    else draft!.first = value;
  }
</script>

{#key draft}
  {#if draft}
    {@const choice = preview(draft.first, draft.last)}
    {@const active = editingEnd ? draft.last : draft.first}
    {@const fallback = editingEnd ? end : start}
    <ReadingDialog title={monthly ? t.chooseMonths : label ? t.chooseDate : t.choose} onclose={() => draft = undefined}>
      <form class="date-editor" method="dialog" onsubmit={() => { if ('apply' in choice) choice.apply(); }}>
        <p>{t.available}: {format(min)} – {format(max)}</p>
        <div class="fields" class:monthly>
          <label class:active={!editingEnd}>{label ?? t.from}
            <input {type} {placeholder} {min} {max} required bind:value={draft.first} onfocus={() => editingEnd = false} />
          </label>
          {#if end !== undefined}
            <label class:active={editingEnd}>{t.until}
              <input {type} {placeholder} {min} {max} required bind:value={draft.last} onfocus={() => editingEnd = true} />
            </label>
          {/if}
        </div>
        {#key editingEnd}
          <Calendar {min} {max} {monthly} {pick} value={calendarValue(active, fallback ?? '')} />
        {/key}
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
  .fields { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; }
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
    .fields.monthly { grid-auto-flow: row; }
  }
  @container dates (width < 16rem) {
    .fields { grid-auto-flow: row; }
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
    .fields { gap: 8px; }
    label { padding: 5px 7px; }
    input { font-size: .88rem; }
    [role=status] { margin-top: 12px; font-size: .81rem; padding: 7px 10px; }
    p { font-size: .78rem; margin-bottom: 10px; }
  }
</style>
