<script lang="ts">
  import Icon from '../../../lib/Icon.svelte';
  import { date } from '../../../lib/format.ts';
  import { resolveRange } from '../../../lib/view.ts';

  let { days, base, end, custom, apply }: {
    days: string[]; base: number; end: number; custom: boolean;
    apply: (range: { base: number; end: number }) => void;
  } = $props();
  let dialog: HTMLDialogElement;
  let start = $state('');
  let finish = $state('');
  const min = $derived(days[0]);
  const max = $derived(days.at(-1)!);
  const range = $derived(resolveRange(days, start, finish));
  const interval = $derived(`${date(days[base])} – ${date(days[end])}`);

  function open() {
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
    <p>Histórico disponible: {date(min)} – {date(max)}.</p>
    <div class="fields">
      <label>Desde<input type="date" {min} {max} required bind:value={start} /></label>
      <label>Hasta<input type="date" {min} {max} required bind:value={finish} /></label>
    </div>
    <div role="status" class:invalid={!range}>
      {#if range}
        <strong>{date(days[range.base])} – {date(days[range.end])}</strong>
        <span>{range.end - range.base + 1} sesiones comunes</span>
      {:else if !start || !finish}
        Completa las dos fechas.
      {:else if start < min || finish < min || start > max || finish > max}
        Elige fechas dentro del histórico disponible.
      {:else if start > finish}
        La fecha inicial debe ser anterior a la final.
      {:else}
        Elige dos sesiones distintas para comparar.
      {/if}
    </div>
    <p>Si no hay dato ese día, usamos la sesión anterior. La primera sesión fija la base 100.</p>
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
  dialog { width: 470px; }
  p { font-size: .9rem; color: var(--muted); }
  .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  label { font-weight: 750; font-size: .88rem; }
  input { display: block; width: 100%; border: 1px solid var(--axis); border-radius: 8px; margin-top: 6px; padding: 10px; font-weight: 600; background: var(--surface); }
  [role=status] { display: grid; gap: 2px; padding: 12px 14px; background: color-mix(in srgb, var(--jade) 9%, transparent); border-left: 3px solid var(--jade); margin-top: 20px; font-size: .9rem; }
  [role=status] span { color: var(--muted); }
  .invalid { border-color: var(--fall); background: var(--tint); }
  .buttons { display: flex; gap: 18px; justify-content: flex-end; font-size: .88rem; }
  @media (max-width: 640px) {
    .dates span { display: none; }
    .dates { width: 34px; padding: 0; }
    .dates.custom { order: 1; width: 100%; }
  }
  @media (max-width: 440px) {
    dialog { padding: 18px; }
    .fields { grid-template-columns: minmax(0, 1fr); }
  }
</style>
