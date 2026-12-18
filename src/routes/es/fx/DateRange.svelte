<script lang="ts">
  import Calendar from './Calendar.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import { date } from '../../../lib/format.ts';
  import { resolveRange } from '../../../lib/view.ts';

  let { days, base, end, custom, apply }: {
    days: string[]; base: number; end: number; custom: boolean;
    apply: (range: { base: number; end: number }) => void;
  } = $props();
  let dialog: HTMLDialogElement;
  let editingStart = $state(true);
  let start = $state('');
  let finish = $state('');
  const min = $derived(days[0]);
  const max = $derived(days.at(-1)!);
  const active = $derived(editingStart ? start : finish);
  const fallback = $derived(days[editingStart ? base : end]);
  const range = $derived(resolveRange(days, start, finish));
  const interval = $derived(`${date(days[base])} – ${date(days[end])}`);

  function open() {
    editingStart = true;
    start = days[base];
    finish = days[end];
    dialog.showModal();
  }
</script>

<button class="dates" class:custom aria-label="Elegir fechas" aria-haspopup="dialog" title={interval} onclick={open}>
  <Icon name="calendar" size={16} />
  {#if custom}{interval}{:else}<span>Fechas</span>{/if}
</button>

<dialog bind:this={dialog} aria-labelledby="range-heading">
  <form method="dialog" onsubmit={() => range && apply(range)}>
    <div class="between">
      <h2 id="range-heading">Elegir fechas</h2>
      <button type="button" aria-label="Cerrar" onclick={() => dialog.close()}><Icon name="close" /></button>
    </div>
    <p>Histórico: {date(min)} – {date(max)}</p>
    <div class="fields">
      <label class:active={editingStart}>Desde
        <input type="date" {min} {max} required bind:value={start} onfocus={() => editingStart = true} />
      </label>
      <label class:active={!editingStart}>Hasta
        <input type="date" {min} {max} required bind:value={finish} onfocus={() => editingStart = false} />
      </label>
    </div>
    {#key editingStart}
      <Calendar {min} {max} value={active.length === 10 && active >= min && active <= max ? active : fallback}
        pick={iso => { if (editingStart) start = iso; else finish = iso; }} />
    {/key}
    <div role="status" class:invalid={!range}>
      {#if range}
        <strong>{date(days[range.base])} – {date(days[range.end])}</strong>
        <span>{range.end - range.base + 1} sesiones comunes</span>
      {:else if !start || !finish}
        Completa las dos fechas.
      {:else if start.length !== 10 || finish.length !== 10 || start < min || finish < min || start > max || finish > max}
        Elige fechas dentro del histórico disponible.
      {:else if start > finish}
        La fecha inicial debe ser anterior a la final.
      {:else}
        Elige dos sesiones distintas para comparar.
      {/if}
    </div>
    <p>Sin datos en la fecha elegida, se usa la sesión anterior. El inicio fija la base 100.</p>
    <div class="buttons">
      <button type="button" onclick={() => dialog.close()}>Cancelar</button>
      <button class="solid" type="submit" disabled={!range}>Aplicar fechas</button>
    </div>
  </form>
</dialog>

<style>
  .dates { padding: 0 10px; min-height: 35px; border-radius: 7px; font-size: .86rem; color: var(--muted); }
  .dates:hover { background: var(--tint); }
  .dates.custom { color: var(--ink); background: color-mix(in srgb, var(--violet) 12%, transparent); }
  dialog { width: 748px; max-width: 94vw; padding: 22px 28px; }
  dialog p { margin: 4px 0 14px; font-size: .84rem; color: var(--muted); }
  .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  label { display: grid; font-size: .8rem; font-weight: 700; border: 1px solid var(--hair); border-radius: 9px; padding: 6px 13px; color: var(--muted); cursor: pointer; }
  label.active { border-color: var(--violet); background: color-mix(in srgb, var(--violet) 7%, transparent); color: var(--violet); }
  input { min-width: 0; width: 100%; border: none; font-size: 1rem; font-weight: 750; padding: 0; color: var(--ink); background: transparent; cursor: text; }
  input::-webkit-calendar-picker-indicator { display: none; }
  input:focus-visible { outline: none; }
  label:has(input:focus-visible) { box-shadow: 0 0 0 2px var(--violet); }
  [role=status] { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 2px; padding: 10px 14px; background: color-mix(in srgb, var(--jade) 9%, transparent); border-left: 3px solid var(--jade); margin: 16px 0 8px; font-size: .9rem; }
  [role=status] span { color: var(--muted); }
  .invalid { border-color: var(--fall); background: var(--tint); }
  .buttons { display: flex; gap: 18px; justify-content: flex-end; font-size: .88rem; }
  @media (min-width: 681px) and (max-height: 740px) {
    dialog { padding: 12px 24px; }
    dialog p { margin: 0 0 8px; }
    [role=status] { margin-top: 8px; }
  }
  @media (max-width: 680px) {
    dialog { width: 430px; padding: 14px; }
    .fields { gap: 8px; }
    label { padding: 5px 7px; }
    input { font-size: .88rem; }
    [role=status] { margin-top: 12px; font-size: .81rem; padding: 7px 10px; }
    dialog p { font-size: .78rem; margin-bottom: 10px; }
  }
  @media (max-width: 640px) {
    .dates span { display: none; }
    .dates { width: 34px; padding: 0; }
    .dates.custom { order: 1; width: 100%; }
  }
</style>
