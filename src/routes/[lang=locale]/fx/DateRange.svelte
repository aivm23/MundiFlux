<script lang="ts">
  import DatePicker from './DatePicker.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import { ui } from '../../../lib/i18n.ts';
  import { rangeIssue, resolveRange } from '../../../lib/view.ts';

  let { days, base, end, custom, apply }: {
    days: string[]; base: number; end: number; custom: boolean;
    apply: (range: { base: number; end: number }) => void;
  } = $props();
  const { t, date } = $derived(ui());
  const interval = $derived(`${date(days[base])} – ${date(days[end])}`);
  let picker: DatePicker;

  function preview(start: string, finish: string) {
    const range = resolveRange(days, start, finish);
    if (!range) return { error: t[rangeIssue(days, start, finish) ?? 'distinct'] };
    return {
      summary: `${date(days[range.base])} – ${date(days[range.end])}`,
      detail: `${range.end - range.base + 1} ${t.sessions}`,
      apply: () => apply(range)
    };
  }
</script>

<button class="dates" class:custom aria-label={t.choose} aria-haspopup="dialog" title={interval} onclick={() => picker.open()}>
  <Icon name="calendar" size={16} />
  {#if custom}{interval}{:else}<span>{t.dates}</span>{/if}
</button>

<DatePicker bind:this={picker} min={days[0]} max={days.at(-1)!} start={days[base]} end={days[end]}
  {preview} help={t.dateHelp} />

<style>
  .dates { padding: 0 10px; min-height: 35px; border-radius: 7px; font-size: .86rem; color: var(--muted); }
  .dates:hover { background: var(--tint); }
  .dates.custom { color: var(--ink); background: color-mix(in srgb, var(--violet) 12%, transparent); }
  @media (max-width: 640px) {
    .dates span { display: none; }
    .dates { width: 34px; padding: 0; }
    .dates.custom { order: 1; width: 100%; }
  }
</style>
