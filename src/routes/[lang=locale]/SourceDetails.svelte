<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ui } from '../../lib/i18n.ts';

  let { label, children }: { label?: string; children: Snippet } = $props();
  const { t } = $derived(ui());
</script>

<details class="snapshot help">
  <summary>{label ?? t.sourceDetails.title}</summary>
  <div class="facts">{@render children()}</div>
</details>

<style>
  details { max-width: 75ch; overflow-wrap: anywhere; }
  summary { width: fit-content; min-block-size: 44px; align-content: center; }
  .facts > :global(p) { font-size: inherit; margin: 0 0 8px; line-height: 1.65; }
  .facts :global(a) { text-decoration: underline; text-underline-offset: 3px; }
</style>
