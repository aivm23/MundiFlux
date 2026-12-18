<script lang="ts">
  import '@fontsource-variable/manrope/index.css';
  import './site.css';
  import { onMount } from 'svelte';
  import type { PageProps } from './$types';
  import { source, readHistory, type Session } from '../../../lib/ecb.ts';
  import { date, index, price } from '../../../lib/format.ts';
  import { decode, encode, type Selection } from '../../../lib/view.ts';
  import original from '../../../lib/eurofxref-hist.zip?url';
  import Icon from '../../../lib/Icon.svelte';
  import Explorer from './Explorer.svelte';

  let { data }: PageProps = $props();
  let sessions = $state.raw<Session[]>([]);
  const days = $derived(sessions.map(s => s.date));
  let selected = $state.raw<Selection | null>(null);
  let failed = $state(false);
  let dark = $state(false);
  let copied = $state(false);
  let manualLink = $state('');
  let method: HTMLDialogElement;

  function restore() {
    if (sessions.length) selected = decode(location.hash, days, data.id);
    copied = false;
    manualLink = '';
  }

  function choose(next: Selection) {
    location.hash = encode(next, days, data.id);
    restore();
  }

  onMount(() => {
    dark = matchMedia('(prefers-color-scheme: dark)').matches;
    async function open() {
      try {
        const response = await fetch(original);
        if (!response.ok) throw new Error('ZIP no disponible');
        sessions = await readHistory(new Uint8Array(await response.arrayBuffer()), data.id);
        restore();
      } catch {
        failed = true;
      }
    }
    void open();
  });

  async function share() {
    if (!selected) return;
    const link = new URL(encode(selected, days, data.id), location.href).href;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      manualLink = link;
    }
  }
</script>

<svelte:window onhashchange={restore} />
<svelte:head>
  <title>Fortaleza de las divisas | MundiFlux</title>
  <link rel="icon" type="image/svg+xml" href="/mundiflux.svg" />
  <meta name="description" content="Compara dos divisas y descubre cómo evoluciona cada una frente a la cesta MF11." />
</svelte:head>

<div class="app" class:dark>
  <header>
    <div class="wrap topbar">
      <a class="brand" href="/es/fx/" aria-label="MundiFlux, inicio">
        <img src="/mundiflux.svg" width="48" height="42" alt="MundiFlux" />
        <span aria-hidden="true">MundiFlux</span>
      </a>
      <nav aria-label="Principal">
        <a href="/es/fx/" aria-current="page">Divisas</a>
        <button onclick={() => method.showModal()} aria-label="Metodología"><Icon name="book" /><span>Metodología</span></button>
      </nav>
      <div class="actions">
        <button class="theme" onclick={() => dark = !dark} aria-pressed={dark} aria-label="Cambiar tema"><Icon name={dark ? 'sun' : 'moon'} size={20} /></button>
        <button class="solid" disabled={!selected} onclick={share} aria-label="Compartir" title="Copiar enlace de esta comparación">
          <Icon name={copied ? 'check' : 'share'} size={17} /><span>{copied ? 'Enlace copiado' : 'Compartir'}</span>
        </button>
      </div>
    </div>
  </header>
  <main class="wrap">
    <div class="heading">
      <h1>Fortaleza de las divisas</h1>
      <div class="asof"><i></i>Datos del BCE al {date(data.end)}</div>
    </div>
    {#if copied}<span class="sr" role="status">Enlace de la comparación copiado</span>{/if}
    {#if manualLink}<label>Enlace para copiar <input readonly value={manualLink} onfocus={e => e.currentTarget.select()} /></label>{/if}
    {#if selected}
      <Explorer {sessions} {days} {selected} {choose} explain={() => method.showModal()} />
    {:else if failed || sessions.length}
      <div class="notice">
        <p role="alert">{failed ? 'No se pudo cargar o verificar el archivo del BCE.' : 'El enlace no corresponde a esta edición, período o método.'}</p>
        {#if failed}<button class="solid" onclick={() => location.reload()}>Volver a cargar</button>
        {:else}<button class="solid" onclick={() => choose(decode('', days, data.id)!)}>Abrir con datos actuales</button>{/if}
      </div>
    {:else}
      <div class="snapshot">
        <p>Referencia de esta edición, sin aplicar selecciones del enlace: 1 CHF = {price(data.rate)} EUR el {date(data.end)}.</p>
        <noscript>Activa JavaScript para cambiar de par y explorar la serie.</noscript>
        <table>
          <caption>Fortaleza frente a MF11, de {date(data.start)} (base 100) a {date(data.end)}</caption>
          <thead><tr><th>Divisa</th><th>Índice</th><th>Sube frente a</th></tr></thead>
          <tbody>
            {#each data.rows as row}
              <tr><th scope="row">{row.code}</th><td>{index(row.level)}</td><td>{row.wins} de 10</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </main>
  <footer class="wrap">
    <span>Fuente: <a href={source}>Banco Central Europeo <Icon name="link" size={14} /></a></span>
    <span>Cálculos de MundiFlux. No son tipos de transacción.</span>
    <button onclick={() => method.showModal()}>MF11 · Edición {data.id.slice(0, 8)} <Icon name="info" size={15} /></button>
  </footer>
  <dialog bind:this={method} aria-labelledby="method-title">
    <div class="between">
      <h2 id="method-title">¿Cómo se calcula MF11?</h2>
      <button aria-label="Cerrar" onclick={() => method.close()}><Icon name="close"/></button>
    </div>
    <p>Cada curva compara una moneda con la misma cesta de once divisas, todas con el mismo peso. La fecha de partida vale 100. Un índice de 105 significa que la divisa ganó un 5 % frente a la cesta.</p>
    <p>Dividimos las unidades por euro de la fecha base entre las de la sesión elegida. Dividimos cada resultado por la media geométrica de los once factores y lo multiplicamos por 100.</p>
    <p>El cambio del par se obtiene al dividir los dos índices y restar uno. «Supera a» cuenta victorias estrictas sobre las otras diez monedas. No mide movimientos de capital.</p>
    <p>Solo usamos fechas con todas las referencias. Cada intervalo fija una base nueva; si la fecha no tiene sesión, se usa la anterior. Al mover el cursor no cambia la base.</p>
    <p>MF-FX 1.0 · {date(data.start)} – {date(data.end)}.<br />
      <a href={original} download="eurofxref-hist.zip">Descargar original del BCE (ZIP)</a></p>
    <small>SHA-256: {data.id}</small>
  </dialog>
</div>
