<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { on } from 'svelte/events';
  import Icon from '../../../lib/Icon.svelte';
  import { ui } from '../../../lib/i18n.ts';
  import { dismissOnBackdrop } from './dismissOnBackdrop.ts';

  let { title, onclose, children, initialFocus }: {
    title: string; onclose: () => void; children: Snippet; initialFocus?: HTMLElement;
  } = $props();
  const id = $props.id();
  const { t } = $derived(ui());
  let dialog: HTMLDialogElement;
  let heading: HTMLHeadingElement;

  onMount(() => {
    dialog.showModal();
    (initialFocus ?? heading).focus();
    // Ignore queued close events after this dialog has been replaced.
    return on(dialog, 'close', onclose);
  });
</script>

<dialog {@attach dismissOnBackdrop} class="consultation" bind:this={dialog} aria-labelledby={id}>
  <div class="between">
    <h2 {id} tabindex="-1" bind:this={heading}>{title}</h2>
    <button aria-label={t.close} onclick={() => dialog.close()}><Icon name="close" /></button>
  </div>
  {@render children()}
</dialog>

<style>
  dialog { width: min(1380px, 94vw); }
</style>
