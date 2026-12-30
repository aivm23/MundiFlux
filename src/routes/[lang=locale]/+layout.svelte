<script lang="ts">
  import '@fontsource-variable/manrope/index.css';
  import './site.css';
  import { onMount } from 'svelte';
  import { ui } from '../../lib/i18n.ts';
  import { setTheme } from './Site.svelte';

  let { children } = $props();
  const theme = $state({ dark: false });
  setTheme(theme);
  onMount(() => { theme.dark = matchMedia('(prefers-color-scheme: dark)').matches; });
  $effect(() => { document.documentElement.lang = ui().lang; });
</script>

<div class="app" class:dark={theme.dark}>
  {@render children()}
</div>
