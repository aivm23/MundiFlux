<script lang="ts">
  import { currencies, type Currency } from '../../../lib/fx.ts';
  import { change } from '../../../lib/format.ts';
  import Flag from '../../../lib/Flag.svelte';

  type Point = Record<Currency, number>;
  let { series, current, from, to, start, cursor, end, choose }: {
    series: Point[]; current: Point; from: Currency; to: Currency;
    start: string; cursor: string; end: string;
    choose: (from: Currency, to: Currency) => void;
  } = $props();
  let full = $state(false);
  let focused = $state<string>();
  const comparison = $derived(start + ' – ' + cursor);

  // The two extreme levels in a session bound all its pairwise log returns.
  const limit = $derived.by(() => {
    let max = 0;
    for (const point of series) {
      const values = Object.values(point);
      max = Math.max(max, Math.log(Math.max(...values) / Math.min(...values)));
    }
    return max;
  });

  function shade(factor: number) {
    const delta = Math.log(factor);
    const step = limit ? Math.min(5, Math.ceil(Math.abs(delta) * 5 / limit)) : 0;
    return color(Math.sign(delta) * step);
  }

  function color(band: number) {
    if (!band || !limit) return 'var(--tint)';
    return `color-mix(in srgb, var(${band > 0 ? '--rise' : '--fall'}) ${Math.abs(band) * 9}%, var(--surface))`;
  }

  function navigate(event: KeyboardEvent, i: number, j: number) {
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (!dx && !dy) return;
    event.preventDefault();
    const step = i + dy === j + dx ? 2 : 1;
    const row = currencies[i + step * dy];
    const col = currencies[j + step * dx];
    if (!row || !col) return;
    const grid = (event.currentTarget as HTMLButtonElement).closest('table')!;
    grid.querySelector<HTMLButtonElement>(`[data-pair="${row}${col}"]`)?.focus();
  }
</script>

<div class="caption">
  <span>Cambio: {comparison}</span>
  <button class="expand" aria-expanded={full} onclick={() => full = !full}>{full ? 'Ver por fila' : 'Matriz completa'}</button>
</div>
<div class="single" class:full>
  <table>
    <caption class="sr">Cruces de {from}</caption>
    <thead><tr><th>Origen</th><th>Destino</th><th>Cambio</th></tr></thead>
    <tbody>
      {#each currencies.filter(code => code !== from) as code}
        {@const factor = current[from] / current[code]}
        <tr>
          <th scope="row">{from}</th>
          <td><button aria-label="{from} frente a {code}" aria-pressed={to === code} onclick={() => choose(from, code)}><Flag {code} />{code}</button></td>
          <td style:background={shade(factor)}>{change(factor)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
<div class="matrix" class:full>
  <p>La divisa de la fila compra la de la columna. Pulsa un porcentaje para comparar.</p>
  <div class="scroll">
    <table>
      <caption class="sr">Matriz de cruces en porcentaje, {comparison}</caption>
      <thead>
        <tr><th scope="col">%</th>
          {#each currencies as code}
            <th scope="col" class:active={code === to}><Flag {code} size={17}/><span>{code}</span></th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each currencies as row, i}
          <tr>
            <th scope="row" class:active={row === from}>{row}</th>
            {#each currencies as col, j}
              {@const factor = current[row] / current[col]}
              {@const selected = from === row && to === col}
              <td>
                {#if row === col}
                  <span class="neutral">0,00</span>
                {:else}
                  {@const pair = row + col}
                  {@const percent = change(factor)}
                  <button style:background={shade(factor)} aria-pressed={selected}
                    aria-label="{row} frente a {col}: {percent}" title="{row}/{col} · {percent}"
                    data-pair={pair} tabindex={(focused ? focused === pair : selected) ? 0 : -1}
                    onfocus={() => focused = pair} onblur={() => focused = undefined}
                    onkeydown={e => navigate(e, i, j)}
                    onclick={() => choose(row, col)}>{percent.replace(/\s*%$/, '')}</button>
                {/if}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <small class="hint">Desliza la matriz para ver todas las columnas.</small>
</div>
<div role="group" aria-label="Escala de color">
  <div class="scale">
    <span>{change(Math.exp(-limit))}</span>
    {#each [-5,-4,-3,-2,-1,0,1,2,3,4,5] as band}
      <i style:background={color(band)}></i>
    {/each}
    <span>{change(Math.exp(limit))}</span>
  </div>
  <small>Escala logarítmica fija: {start} – {end}.</small>
</div>

<style>
  .caption, .scale { display: flex; align-items: center; justify-content: space-between; }
  .caption { flex-wrap: wrap; gap: 6px; margin-block: 14px 5px; font-size: .93rem; font-weight: 750; }
  .expand, .single, .hint { display: none; }
  p, small { color: var(--muted); font-size: .82rem; }
  p { margin-bottom: 10px; }
  .scroll { --header: 43px; overflow: auto; max-height: 74vh; scroll-padding: 57px 0 0 var(--header); }
  .matrix table { table-layout: fixed; border-spacing: 0 3px; border-collapse: separate; }
  .matrix td, .matrix th { padding: 0; text-align: center; border: 0; }
  .matrix td { padding-inline: 1.5px; }
  .matrix th { color: var(--muted); font-size: .78rem; font-weight: 800; background: var(--surface); }
  .matrix th.active { color: var(--violet); background: color-mix(in srgb, var(--violet) 9%, var(--surface)); border-radius: 5px; }
  .matrix thead th { position: sticky; top: 0; z-index: 2; height: 48px; line-height: 1.2; }
  thead span { display: block; margin-top: 2px; }
  .matrix th:first-child { position: sticky; left: 0; width: var(--header); z-index: 1; }
  .matrix thead th:first-child { z-index: 3; }
  .matrix button, .neutral { width: 100%; height: clamp(33px, 4.55vh, 46px); font-size: .76rem; border-radius: 5px; }
  .neutral { display: grid; place-items: center; color: var(--muted); background: var(--tint); }
  .matrix button[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--ink); font-weight: 850; }
  .matrix button:hover, .matrix button:focus-visible { outline: 2px solid var(--violet); outline-offset: -1px; color: var(--ink); }
  .scale { margin: 15px 0 5px; font-size: .78rem; font-weight: 700; gap: 2px; }
  .scale i { height: 10px; flex: 1; border-radius: 2px; }
  .scale span { margin-inline: 5px; }
  @media (max-width: 760px) {
    .expand { display: inline-flex; color: var(--violet); font-size: .86rem; min-height: 38px; }
    .single:not(.full), .hint { display: block; }
    .matrix:not(.full) { display: none; }
    /* Keep whole signed values between the sticky header and the right edge. */
    .scroll { --visible: 9; scroll-snap-type: x mandatory; }
    .matrix table { width: calc(var(--header) + (100% - var(--header)) * 11 / var(--visible)); }
    .matrix td { scroll-snap-align: none start; }
    .single td { padding: 3px 7px; }
    .single button { min-height: 42px; padding: 0 9px; }
    .single button[aria-pressed=true] { box-shadow: inset 0 -3px var(--violet); }
    .single td:last-child { font-weight: 700; }
    .matrix button, .neutral { height: 42px; }
  }
  @media (max-width: 630px) { .scroll { --visible: 7; } }
  @media (max-width: 500px) { .scroll { --visible: 5; } }
  @media (max-width: 379px) { .scroll { --visible: 4; } }
</style>
