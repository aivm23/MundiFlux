<script lang="ts">
  import Icon from '../../../lib/Icon.svelte';
  import { ui } from '../../../lib/i18n.ts';

  const { t, locale } = $derived(ui());

  let { min, max, value, monthly, pick }: {
    min: string; max: string; value: string; monthly: boolean; pick: (value: string) => void;
  } = $props();
  const months = $derived.by(() => {
    const format = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
    return Array.from({ length: 12 }, (_, i) => {
      const name = format.format(new Date(Date.UTC(2000, i, 1)));
      return name[0].toUpperCase() + name.slice(1);
    });
  });
  const first = $derived(Number(min.slice(0, 4)));
  const years = $derived(Array.from({ length: Number(max.slice(0, 4)) - first + 1 }, (_, i) => first + i));
  const [year, month, day] = $derived(value.split('-').map(Number));
  const offset = $derived((new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7);
  const parts = $derived(monthly ? ['year', 'month'] as const : ['year', 'month', 'dayOfMonth'] as const);
  let panel = $state('year');

  function daysIn(y: number, m: number) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function iso(y: number, m: number, d: number) {
    return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
  }

  function yearMonth(y: number, m: number) {
    return `${y}-${String(m).padStart(2, '0')}`;
  }

  function outside(y: number, m: number) {
    if (!monthly) return iso(y, m, 1) > max || iso(y, m, daysIn(y, m)) < min;
    const key = yearMonth(y, m);
    return key < min || key > max;
  }

  function move(y: number, m: number) {
    const next = monthly ? yearMonth(y, m) : iso(y, m, Math.min(day, daysIn(y, m)));
    pick(next < min ? min : next > max ? max : next);
  }

  // A single Tab stop per grid. Arrow keys move focus without changing the dates.
  function navigate(event: KeyboardEvent) {
    if (!event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const target = event.currentTarget as HTMLButtonElement;
    const grid = target.parentElement!;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    const cells = Array.from(grid.querySelectorAll('button'));
    cells[cells.indexOf(target) + steps[event.key]]?.focus();
  }
</script>

<div class="panels" role="group" aria-label={t.datePart}>
  {#each parts as part}
    <button type="button" aria-pressed={panel === part} onclick={() => panel = part}>{t[part]}</button>
  {/each}
</div>
<div class="calendar">
  <div class="years" class:visible={panel === 'year'}>
    <h3>{t.year}</h3>
    <div class="tiles" role="group" aria-label={t.year}>
      {#each years as y}
        <button type="button" aria-pressed={y === year} tabindex={y === year ? 0 : -1}
          onkeydown={navigate} onclick={() => move(y, month)}>{y}</button>
      {/each}
    </div>
  </div>
  <div class="months" class:visible={panel === 'month'}>
    <h3>{t.month}</h3>
    <div class="tiles" role="group" aria-label={t.month}>
      {#each months as name, i}
        <button type="button" aria-label={name} disabled={outside(year, i + 1)} aria-pressed={i + 1 === month}
          tabindex={i + 1 === month ? 0 : -1} onkeydown={navigate} onclick={() => move(year, i + 1)}>{name.slice(0, 3)}</button>
      {/each}
    </div>
  </div>
  {#if !monthly}
    <div class="days" class:visible={panel === 'dayOfMonth'}>
      <div class="between">
        <button type="button" aria-label={t.previousMonth} disabled={outside(year, month - 1)} onclick={() => move(year, month - 1)}><Icon name="previous" /></button>
        <strong>{months[month - 1]} {year}</strong>
        <button type="button" aria-label={t.nextMonth} disabled={outside(year, month + 1)} onclick={() => move(year, month + 1)}><Icon name="next" /></button>
      </div>
      <div class="tiles weekdays" aria-hidden="true">
        {#each t.weekdays as label}<span>{label}</span>{/each}
      </div>
      <div class="tiles" role="group" aria-label={t.dayOfMonth}>
        {#each Array(daysIn(year, month)) as _, i}
          {@const key = iso(year, month, i + 1)}
          <button type="button" style:grid-column={i === 0 ? offset + 1 : undefined} disabled={key < min || key > max}
            aria-pressed={i + 1 === day} tabindex={i + 1 === day ? 0 : -1}
            onkeydown={navigate} onclick={() => pick(key)}>{i + 1}</button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .calendar { display: grid; grid-template-columns: 1fr 1.14fr; gap: 12px 26px; margin-top: 17px; }
  .panels { display: none; }
  h3 { margin: 0 0 5px; color: var(--muted); font-size: .82rem; }
  .tiles { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
  .months .tiles { grid-template-columns: repeat(4, 1fr); }
  .days { grid-area: 1 / 2 / 3; padding-left: 24px; border-left: 1px solid var(--hair); }
  .days .tiles { grid-template-columns: repeat(7, 1fr); }
  .weekdays { margin: 14px 0 9px; text-align: center; font-size: .78rem; color: var(--muted); }
  button { min-height: 32px; font-size: .86rem; border-radius: 7px; font-weight: 650; }
  .days button { min-height: 37px; }
  .years button, .months button { background: var(--surface); }
  button:hover:not(:disabled) { background: var(--tint); }
  button[aria-pressed=true], button[aria-pressed=true]:hover:not(:disabled) { background: var(--violet); color: var(--surface); }
  @container dates (width < 36rem) {
    .panels { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; margin-top: 14px; background: var(--tint); padding: 3px; border-radius: 9px; }
    .calendar { display: block; margin-top: 10px; }
    .calendar > div:not(.visible), h3 { display: none; }
    .days { padding: 0; border: 0; }
    .years button, .months button { min-height: 36px; }
    .days button { min-height: 30px; }
    .weekdays { margin: 5px 0; }
  }
  @container dates (width < 14rem) {
    .years .tiles, .months .tiles { grid-template-columns: repeat(3, 1fr); }
    .days strong { text-align: center; }
    .days button { font-size: .8rem; }
  }
</style>
