<script lang="ts" generics="T extends string">
  import type { HTMLSelectAttributes } from 'svelte/elements';
  import Icon from '../../lib/Icon.svelte';
  import './picker.css';

  let { id, label, describedBy, value = $bindable(), options, format, onkeydown }: {
    onkeydown?: HTMLSelectAttributes['onkeydown'];
    id?: string; label: string; describedBy?: string; value: T; options: readonly T[]; format: (value: T) => string;
  } = $props();
</script>

<span class="picker">
  <b aria-hidden="true">{format(value)}</b>
  <Icon name="down" />
  <select {id} aria-label={label} aria-describedby={describedBy} bind:value {onkeydown}>
    {#each options as key (key)}
      <option value={key}>{format(key)}</option>
    {/each}
  </select>
</span>

<style>
  b { flex: 1; min-width: 0; font-weight: 750; overflow-wrap: anywhere; }
</style>
