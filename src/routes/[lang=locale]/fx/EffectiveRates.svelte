<script lang="ts">
  import { bis } from '../../../lib/bis-eer.ts';
  import { effectiveRates } from '../../../lib/effective.ts';
  import Flag from '../../../lib/Flag.svelte';
  import Icon from '../../../lib/Icon.svelte';
  import { ui } from '../../../lib/i18n.ts';
  import DatePicker from './DatePicker.svelte';
  import '../reading-reflow.css';

  const { t, names, date, month, index, change } = $derived(ui());
  const copy = $derived(t.effective);
  const latest = bis.months.at(-1)!.month;
  let picker: DatePicker;

  function compare(from: string, to: string) {
    return { from, to, rows: effectiveRates(from, to) };
  }

  let period = $state.raw(compare(bis.months.at(-13)!.month, latest));
  const { from, to, rows } = $derived(period);
  const interval = (start: string, end: string) => `${month(start)} – ${month(end)}`;

  function preview(start: string, end: string) {
    const next = compare(start, end);
    if (!next.rows.length) return { error: copy.invalidRange };
    return { summary: interval(start, end), apply: () => period = next };
  }

  const extent = $derived(Math.max(...rows.flatMap(row => [Math.abs(row.nominal.factor - 1), Math.abs(row.real.factor - 1)])));
</script>

<div class="effective reading-reflow">
  <p>{copy.scope}</p>
  <div class="selection">
    <button aria-haspopup="dialog" onclick={() => picker.open()}>
      <Icon name="calendar" size={17} />{t.chooseMonths}
      <strong>{interval(from, to)}</strong>
    </button>
    <DatePicker bind:this={picker} monthly min={bis.months[0].month} max={latest} start={from} end={to} {preview} />
    <div class="source">
      <b>{copy.basis}</b>
      <span><a href={bis.source}>BIS</a> · {copy.captured} <time datetime={bis.capturedAt}>{date(bis.capturedAt)}</time></span>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th scope="col">{t.currency}</th>
        <th scope="col">{copy.nominal}</th>
        <th scope="col">{copy.real}</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.code)}
        <tr>
          <th scope="row"><span class="currency"><Flag code={row.code} size={18} />{row.code}</span><span class="sr">{names.of(row.code)}</span></th>
          {#each [{ label: copy.nominal, measure: row.nominal }, { label: copy.real, measure: row.real }] as { label, measure }}
            {@const shift = extent ? (measure.factor - 1) / extent * 50 : 0}
            <td data-reading-label={label}>
              <div class="measurement">
                <svg aria-hidden="true" viewBox="0 0 100 16" preserveAspectRatio="none">
                  <path d="M0 8H100" stroke="var(--hair)" />
                  <rect x={50 + Math.min(shift, 0)} y="4" width={Math.abs(shift)} height="8" rx="1" />
                  <path d="M50 0V16" stroke="var(--axis)" vector-effect="non-scaling-stroke" />
                </svg>
                <div>
                  <strong>{change(measure.factor)}</strong>
                  <span>{index(measure.start)} → {index(measure.end)}</span>
                </div>
              </div>
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
  <details>
    <summary>{copy.method}</summary>
    <p>{copy.change}</p>
    <p>{copy.basket}</p>
    <p>{copy.revisions}</p>
    <p>{copy.credit} <a href="https://data.bis.org/help/legal">{copy.terms}</a></p>
  </details>
</div>

<style>
  :global(dialog.consultation):has(.effective) { width: min(900px, 94vw); }
  p { margin: 4px 0 12px; max-width: 80ch; font-size: .9rem; color: var(--muted); }
  .selection { display: flex; align-items: flex-end; gap: 8px 16px; flex-wrap: wrap; margin-block: 16px 10px; }
  .selection button { min-height: 44px; flex-wrap: wrap; padding: 6px 12px; border: 1px solid var(--hair); border-radius: 8px; font-size: .88rem; color: var(--violet); }
  .selection button:hover { background: var(--tint); }
  .selection strong { color: var(--ink); }
  .source { display: grid; gap: 3px; margin-left: auto; text-align: right; font-size: .82rem; color: var(--muted); font-weight: 550; }
  .source b { color: var(--ink); }
  table { table-layout: fixed; line-height: 1.32; }
  th:first-child { width: 80px; }
  th, td { padding: 5px 4px; }
  th:not(:first-child), td { padding-left: 20px; }
  thead th { white-space: normal; }
  tbody tr:hover { background: var(--tint); }
  .currency { display: flex; align-items: center; gap: 8px; }
  .measurement { display: grid; grid-template-columns: minmax(0, 1fr) 6.75rem; align-items: center; gap: 12px; }
  .measurement div { min-width: 0; }
  .measurement strong { font-size: .97rem; }
  .measurement span { display: block; font-size: .77rem; color: var(--muted); white-space: normal; overflow-wrap: normal; }
  svg { width: 100%; min-width: 0; height: 16px; fill: var(--jade); }
  td:last-child svg { fill: var(--violet); }
  summary { cursor: pointer; font-weight: 750; padding: 14px 0; font-size: .9rem; }
  @container (width < 35rem) {
    .selection button { width: 100%; }
    .selection { gap: 10px; }
    .source { flex: 0 0 100%; text-align: left; }
    th:first-child { width: 3.875rem; }
    th, th:not(:first-child), td { padding-inline: 3px; }
    .currency :global(svg) { display: none; }
    .measurement { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    .measurement svg { height: 10px; grid-row: 2; }
  }
  @container (width < 560px) {
    .measurement span { font-size: .7rem; }
  }
  @container (width < 16rem) {
    table, tbody, thead tr, thead th:first-child { display: block; }
    thead th:not(:first-child) {
      position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%);
    }
    th:first-child { width: auto; }
    tbody tr { display: grid; padding-block: 4px; border-bottom: 1px solid var(--hair); }
    tbody th, td { border: 0; }
    td { display: grid; grid-template-columns: minmax(0, 1fr) minmax(5rem, 1.25fr); gap: 8px; }
    td[data-reading-label]::before { content: attr(data-reading-label) / ""; }
    .measurement span { font-size: .77rem; }
  }
  @container (width < 12rem) {
    tbody td[data-reading-label] { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  }
</style>
