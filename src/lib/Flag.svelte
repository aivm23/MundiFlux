<script lang="ts">
  import type { Currency } from './fx.ts';
  let { code, size = 22 }: { code: Currency; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#fff" d="M0 0h24v24H0z" />
  {#if code === 'CHF'}
    <path fill="#e82c30" d="M0 0h24v24H0z"/><path stroke="white" stroke-width="4" d="M5 12h14M12 5v14"/>
  {:else if code === 'EUR'}
    <path fill="#1648ad" d="M0 0h24v24H0z"/>
    {#each Array(12) as _, i}
      <path transform="rotate({i * 30} 12 12)" d="M12 3.3l.4.8 1 .15-.7.65.16 1-1-.5-.85.5.2-1-.7-.65 1-.15Z" fill="#ffdf41"/>
    {/each}
  {:else if code === 'JPY'}
    <circle cx="12" cy="12" r="6.6" fill="#c60037"/>
  {:else if code === 'CNY'}
    <path fill="#ef3631" d="M0 0h24v24H0z"/><path fill="#ffdf41" d="m8 5 1.2 3.4H13l-3 2.2 1.1 3.5-3.1-2.2-3 2.2 1-3.5-3-2.2h3.8z"/>
    {#each [[13,4],[16,6.5],[16,10],[13,13]] as [x,y]}<circle cx={x} cy={y} r=".9" fill="#ffdf41"/>{/each}
  {:else if code === 'CAD'}
    <path fill="#e32639" d="M0 0h5v24H0zm19 0h5v24h-5zM12 4l1.6 3.6 1.8-.8-.8 4.6 2-1.6.6 1.6 1.4-.25-1 2 1 .3-4 3.1.4 1.1-2.7-.4v3h-.6v-3l-2.7.4.4-1.1-4-3.1 1-.3-1-2 1.4.25.6-1.6 2 1.6-.8-4.6 1.8.8Z"/>
  {:else if code === 'USD'}
    {#each Array(7) as _, i}<rect y={i * 3.7} width="24" height="1.85" fill="#c73348"/>{/each}
    <path fill="#203b78" d="M0 0h12v13H0z"/>
    {#each Array(16) as _, i}<circle cx={1.4+i%4*3} cy={2+Math.floor(i/4)*3} r=".65" fill="white"/>{/each}
  {:else if code === 'SEK' || code === 'NOK'}
    <path fill={code === 'SEK' ? '#0069a4' : '#d32a42'} d="M0 0h24v24H0z"/>
    {#if code === 'NOK'}<path d="M9 0v24M0 12h24" stroke="white" stroke-width="6"/>{/if}
    <path d="M9 0v24M0 12h24" stroke={code === 'SEK' ? '#ffd334' : '#103876'} stroke-width="3.5"/>
  {:else}
    <path fill="#143577" d="M0 0h24v24H0z"/>
    <g transform={code === 'GBP' ? '' : 'scale(.56)'}>
      <path d="M-4 2 28 22M-4 22 28 2" stroke="white" stroke-width="4"/>
      <path d="M-4 2 28 22M-4 22 28 2" stroke="#e22e40" stroke-width="1.7"/>
      <path d="M12 0v24M0 12h24" stroke="white" stroke-width="7"/>
      <path d="M12 0v24M0 12h24" stroke="#e22e40" stroke-width="4"/>
    </g>
    {#if code !== 'GBP'}
      {#each [[17,6],[15,12],[21,10],[18,17]] as [x,y]}
        <circle cx={x} cy={y} r="1.3" stroke="white" stroke-width=".5" fill={code === 'AUD' ? 'white' : '#e22e40'}/>
      {/each}
      {#if code === 'AUD'}<circle cx="8" cy="18" r="2" fill="white"/>{/if}
    {/if}
  {/if}
</svg>

<style>
  svg { border-radius: 50%; box-shadow: 0 0 0 1px #8293a330; flex: none; }
</style>
