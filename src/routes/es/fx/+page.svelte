<script lang="ts">
  import type { PageProps } from './$types';
  import { source } from '../../../lib/ecb.ts';

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Fortaleza de las divisas | MundiFlux</title>
  <meta name="description" content="Compara dos divisas y descubre cómo evoluciona cada una frente a la cesta MF11." />
</svelte:head>

<main>
  <h1>MundiFlux</h1>
  <p>Referencia de la edición: 1 CHF compra {data.rate.toLocaleString('es-ES', { minimumFractionDigits: 4 })} EUR el {data.end}.</p>
  <table>
    <caption>Fortaleza frente a MF11, de {data.start} (base 100) a {data.end}</caption>
    <thead><tr><th>Divisa</th><th>Índice</th><th>Sube frente a</th></tr></thead>
    <tbody>
      {#each data.rows as row}
        <tr>
          <th scope="row">{row.code}</th>
          <td>{row.level.toLocaleString('es-ES', { maximumFractionDigits: 2 })}</td>
          <td>{row.wins} de 10</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p>Fuente: <a href={source}>Banco Central Europeo</a>. Índices y cruces calculados por MundiFlux. No son tipos de transacción.</p>
</main>
