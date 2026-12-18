<script lang="ts">
  import { line } from 'd3-shape';
  import { currencies, exchange, levels, ranking, type Currency } from '../../../lib/fx.ts';
  import type { Session } from '../../../lib/ecb.ts';
  import { periods, startOf, type Selection } from '../../../lib/view.ts';
  import { change, date, index, price } from '../../../lib/format.ts';
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import Plot from './Plot.svelte';
  import DateRange from './DateRange.svelte';
  import Crosses from './Crosses.svelte';
  import FrancEpisode from './FrancEpisode.svelte';

  let { sessions, days, selected, choose, explain }: {
    sessions: Session[]; days: string[]; selected: Selection;
    choose: (s: Selection) => void; explain: () => void;
  } = $props();

  const names = new Intl.DisplayNames('es', { type: 'currency' });
  const from = $derived(selected.from);
  const to = $derived(selected.to);
  const base = $derived(selected.base);
  const last = $derived(days.length - 1);
  const end = $derived(selected.end ?? last);
  const first = $derived(sessions[base].quotes);
  const series = $derived(sessions.slice(base, end + 1).map(s => levels(first, s.quotes)));
  const windows = $derived(periods.map(label => ({ label, base: startOf(days, label) })));
  let preview = $state<number | null>(null);
  let table = $state(false);
  let highlight = $state<Currency>();
  const at = $derived(preview !== null && preview >= base && preview <= end ? preview : selected.at);
  const current = $derived(series[at - base]);
  const factor = $derived(current[from] / current[to]);
  const rate = $derived(exchange(sessions[at].quotes, from, to));
  const order = $derived(ranking(first, sessions[selected.at].quotes));
  const rows = $derived.by(() => {
    if (at === selected.at) return order;
    const live = ranking(first, sessions[at].quotes);
    return order.map(row => live.find(r => r.code === row.code)!);
  });

  // Use one scale per sparkline to show direction, not relative magnitude.
  function spark(code: Currency) {
    const length = Math.min(series.length, 64);
    const samples = Array.from({ length }, (_, i) => series[Math.round((series.length - 1) * i / (length - 1))][code]);
    const min = Math.min(...samples);
    const range = Math.max(...samples) - min || 1;
    return line<number>().x((_, i) => i * 63 / (length - 1)).y(v => 20 - 18 * (v - min) / range)(samples);
  }
  const sparks = $derived(Object.fromEntries(currencies.map(c => [c, spark(c)])));

  function select(patch: Partial<Selection>) {
    preview = null;
    choose({ ...selected, ...patch });
  }

  function setCurrency(side: 'from' | 'to', code: Currency) {
    if (code === (side === 'from' ? to : from)) select({ from: to, to: from });
    else select({ [side]: code });
  }
</script>

{#snippet picker(side: 'from' | 'to', code: Currency)}
  <div class="picker">
    <Flag {code} size={30} /><b>{code}</b><Icon name="down" />
    <select aria-label={side === 'from' ? 'Divisa de origen' : 'Divisa de destino'} value={code}
      onchange={e => setCurrency(side, e.currentTarget.value as Currency)}>
      {#each currencies as c}<option value={c}>{c} · {names.of(c)}</option>{/each}
    </select>
  </div>
{/snippet}

<svelte:window onhashchange={() => preview = null} />

<div class="board" class:crosses={selected.crosses}>
  <section class="studio" aria-label="Comparador de divisas">
    <div class="pair">
      <div class="pickers">
        {@render picker('from', from)}
        <button class="swap" aria-label="Invertir par" onclick={() => select({ from: to, to: from })}><Icon name="swap" size={20}/></button>
        {@render picker('to', to)}
      </div>
      <div class="quote">
        <strong data-testid="rate">1 {from} = {price(rate)} {to}</strong>
        <b class="change" data-testid="change" class:loss={factor < 1}>{change(factor)}</b>
      </div>
    </div>
    <div class="tools">
      <div class="periods" role="group" aria-label="Intervalo desde la base">
        {#each windows as period}
          <button aria-pressed={base === period.base && end === last}
            onclick={() => select({ base: period.base, end: last, at: last })}>{period.label}</button>
        {/each}
      </div>
      <DateRange {days} {base} {end} custom={end !== last || !windows.some(w => w.base === base)}
        apply={range => select({ ...range, at: range.end })} />
      <div class="modes" role="group" aria-label="Visualización">
        <button aria-label="Gráfico" title="Gráfico" aria-pressed={!table} onclick={() => table = false}><Icon name="chart" /></button>
        <button aria-label="Tabla" title="Tabla" aria-pressed={table} onclick={() => table = true}><Icon name="table" /></button>
      </div>
    </div>
    <div class="legend">
      <span><i class="stroke"></i>{from} <b>{index(current[from])}</b></span>
      <span><i class="stroke second"></i>{to} <b>{index(current[to])}</b></span>
      <button onclick={explain}>Base 100 <Icon name="info" size={15}/></button>
    </div>
    {#if table}
      <div class="history">
        <table>
          <caption class="sr">Evolución de {from} y {to}, últimos registros hasta el cursor</caption>
          <thead><tr><th>Fecha</th><th>{from}</th><th>{to}</th><th>{from}/{to}</th></tr></thead>
          <tbody>
            {#each Array(Math.min(at - base + 1, 12)) as _, i}
              {@const point = series[at - base - i]}
              <tr>
                <th scope="row">{date(days[at - i])}</th>
                <td>{index(point[from])}</td><td>{index(point[to])}</td>
                <td>{price(exchange(sessions[at - i].quotes, from, to))}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <Plot {series} {from} {to} {base} {days} {at} {highlight}
        inspect={i => preview = i} commit={i => select({ at: i })} />
    {/if}
    <div class="ruler">
      <div class="date"><Icon name="calendar" size={16}/>{date(days[base])}</div>
      <div class="slider">
        <input type="range" min={base} max={end} value={at} aria-label="Sesión"
          aria-valuetext={date(days[at])} oninput={e => preview = +e.currentTarget.value}
          onchange={e => select({ at: +e.currentTarget.value })} />
      </div>
      <div class="steppers">
        <button aria-label="Sesión anterior" disabled={at === base} onclick={() => select({ at: at - 1 })}><Icon name="previous" size={16}/></button>
        <strong>{date(days[at])}</strong>
        <button aria-label="Sesión siguiente" disabled={at === end} onclick={() => select({ at: at + 1 })}><Icon name="next" size={16}/></button>
      </div>
    </div>
    <p class="reading" aria-live={preview === null ? 'polite' : 'off'}>
      {#if at === base}
        Todas las divisas parten de 100. Avanza una sesión para comparar.
      {:else}
        {@const point = current}
        <strong>{from}</strong> {point[from] > point[to] ? 'gana' : point[from] < point[to] ? 'pierde' : 'no cambia'}
        {#if point[from] !== point[to]}un {index(Math.abs(factor - 1) * 100)} %{/if}
        frente al <strong>{to}</strong>.
        {#if point[from] > 100 && point[to] > 100}Ambas divisas suben frente a la cesta.
        {:else if point[from] < 100 && point[to] < 100}Ambas divisas bajan frente a la cesta.
        {:else}El {from} supera a {rows.find(r => r.code === from)!.wins} de las otras 10 divisas.{/if}
      {/if}
    </p>
    <FrancEpisode {days} {base} {end} {at} {select}
      reset={() => { table = false; location.hash = ''; }} />
  </section>
  <aside>
    <h2 class="sr">{selected.crosses ? 'Cruces' : 'Clasificación'}</h2>
    <div class="between">
      <div class="readings" role="group" aria-label="Vista de las once divisas">
        <button aria-pressed={!selected.crosses} onclick={() => select({ crosses: false })}>Clasificación</button>
        <button aria-pressed={!!selected.crosses} onclick={() => select({ crosses: true })}>Cruces</button>
      </div>
      <button class="help" onclick={explain} aria-label="Cómo se calcula MF11">MF11 <Icon name="info" size={15}/></button>
    </div>
    {#if selected.crosses}
      <Crosses {series} {current} {from} {to} start={date(days[base])} cursor={date(days[at])} end={date(days[end])}
        choose={(from, to) => select({ from, to })} />
    {:else}
      <table class="ranks">
        <caption class="sr">Clasificación del {date(days[base])} al {date(days[at])}</caption>
        <thead><tr><th scope="col">N.º</th><th scope="col">Divisa</th><th class="mini" scope="col" title="Trayectoria del período completo"><span class="sr">Trayectoria del período completo</span></th><th scope="col">Cambio</th><th scope="col">Supera a</th></tr></thead>
        <tbody>
          {#each rows as row (row.code)}
            {@const code = row.code}
            <tr class:first={code === from} class:second={code === to}>
              <td>{row.rank}</td>
              <th scope="row">
                <button title={names.of(code)} aria-label={`Comparar ${code}`} onclick={() => setCurrency('from', code)}
                  onmouseenter={() => highlight = code} onmouseleave={() => highlight = undefined}
                  onfocus={() => highlight = code} onblur={() => highlight = undefined}>
                  <Flag {code}/>{code}
                </button>
              </th>
              <td class="mini">
                <svg aria-hidden="true" viewBox="-1 0 65 22"><path d={sparks[code]} fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/></svg>
              </td>
              <td class:gain={row.level > 100} class:loss={row.level < 100}>{change(row.level / 100)}</td>
              <td>{row.wins}/10</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </aside>
</div>
