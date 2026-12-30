<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ui } from '../../lib/i18n.ts';

  let { children }: { children: Snippet } = $props();
  const { t } = $derived(ui());
</script>

<section class="questions" aria-labelledby="questions">
  <h2 id="questions" tabindex="-1">{t.exploreQuestions}</h2>
  <div class="options">
    {@render children()}
  </div>
</section>

<style>
  .questions { margin-top: 32px; }
  #questions { scroll-margin-top: 16px; font-size: clamp(1.5rem, 2.3vw, 2rem); margin-bottom: 16px; }
  .options { display: grid; grid-template-columns: repeat(auto-fit, minmax(25%, 1fr)); }
  .options > :global(*) { padding: 22px clamp(14px, 1.5vw, 22px); }
  @media (min-width: 1011px) {
    .options > :global(:not(:nth-child(4n+1))) { border-left: 1px solid var(--hair); }
    .options > :global(:nth-child(n+5)) { border-top: 1px solid var(--hair); }
  }
  .options > :global(button), .options :global(.events section) { display: flex; flex-direction: column; align-items: flex-start; justify-content: start; text-align: left; gap: 6px; }
  .options :global(.events) { display: flex; flex-direction: column; }
  .options :global(.events section) { position: relative; flex: 1; }
  .options :global(span), .options :global(.category) { font-size: .83rem; color: var(--muted); font-weight: 600; }
  .options :global(.category) { display: flex; gap: 8px; align-items: center; font-weight: 800; color: var(--rise); letter-spacing: 0; }
  .options > :global(button:nth-of-type(odd) .category) { color: var(--violet); }
  .options :global(b), .options :global(.events h3) { font-size: 1.1rem; font-weight: 780; line-height: 1.35; letter-spacing: -.025em; max-width: 32ch; text-wrap: balance; margin: 8px 0 0; }
  .options :global(.events h3) { margin-top: 14px; }
  .options :global(.events button), .options :global(.action) { display: flex; align-items: center; gap: 4px; color: var(--violet); font-size: .87rem; font-weight: 750; min-height: 44px; margin-top: auto; }
  .options :global(.events button::after) { content: ''; position: absolute; inset: 0; }
  .options > :global(button:hover), .options :global(.events:has(button:hover)) { background: var(--tint); }
  @media (min-width: 641px) and (max-width: 1010px) {
    .options { grid-template-columns: repeat(auto-fit, minmax(50%, 1fr)); }
    .options > :global(:nth-child(even)) { border-left: 1px solid var(--hair); }
    .options > :global(:nth-child(n+3)) { border-top: 1px solid var(--hair); }
  }
  @media (max-width: 640px) {
    .options { grid-template-columns: minmax(0, 1fr); }
    .options > :global(*) { padding: 16px 0 8px; }
    .options > :global(* + *) { border-top: 1px solid var(--hair); }
    .options :global(b), .options :global(.events h3) { max-width: none; font-size: 1.03rem; }
  }
</style>
