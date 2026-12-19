<script lang="ts">
  import { bis } from '../../../lib/bis-eer.ts';
  import { effectiveRates } from '../../../lib/effective.ts';
  import Flag from '../../../lib/Flag.svelte';
  import { ui } from '../../../lib/i18n.ts';

  const { t, locale, names, date, index, change } = $derived(ui());
  const copy = $derived(t.effective);
  const calendar = $derived(new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }));
  const months = $derived(bis.months.map(({ month }) => ({ month, label: calendar.format(new Date(month)) })));
  let from = $state(bis.months.at(-13)!.month);
  let to = $state(bis.months.at(-1)!.month);
  const rows = $derived(effectiveRates(from, to));
  const extent = $derived(Math.max(...rows.flatMap(row => [Math.abs(row.nominal.factor - 1), Math.abs(row.real.factor - 1)])));
</script>

<div class="effective">
  <p>{copy.scope}</p>
  <div class="selection">
    <label>{t.from}
      <select bind:value={from}>
        {#each months as { month, label }}
          <option value={month} disabled={month >= to}>{label}</option>
        {/each}
      </select>
    </label>
    <label>{t.until}
      <select bind:value={to}>
        {#each months as { month, label }}
          <option value={month} disabled={month <= from}>{label}</option>
        {/each}
      </select>
    </label>
    <div class="source">
      <b>{copy.basis}</b>
      <span><a href={bis.source}>BIS</a> · {copy.captured} <time datetime={bis.capturedAt}>{date(bis.capturedAt)}</time></span>
    </div>
  </div>
  <table>
    <thead>
      <tr><th scope="col">{t.currency}</th><th scope="col">{copy.nominal}</th><th scope="col">{copy.real}</th></tr>
    </thead>
    <tbody>
      {#each rows as row (row.code)}
        <tr>
          <th scope="row"><span class="currency"><Flag code={row.code} size={18} />{row.code}</span><span class="sr">{names.of(row.code)}</span></th>
          {#each [row.nominal, row.real] as measure}
            {@const shift = extent ? (measure.factor - 1) / extent * 50 : 0}
            <td>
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
  .effective { container-type: inline-size; }
  p { margin: 4px 0 12px; max-width: 80ch; font-size: .9rem; color: var(--muted); }
  .selection { display: flex; align-items: flex-end; gap: 8px 16px; flex-wrap: wrap; margin-block: 16px 10px; }
  label, .source { display: grid; gap: 3px; font-size: .82rem; font-weight: 700; }
  label { flex: 1; min-width: 0; max-width: 170px; }
  select { min-width: 0; height: 44px; padding-inline: 8px; border: 1px solid var(--axis); border-radius: 8px; background: var(--surface); font-size: .94rem; }
  .source { margin-left: auto; text-align: right; color: var(--muted); font-weight: 550; }
  .source b { color: var(--ink); }
  table { table-layout: fixed; line-height: 1.32; }
  th:first-child { width: 80px; }
  th, td { padding: 5px 4px; }
  th:not(:first-child), td { padding-left: 20px; }
  thead th { white-space: normal; }
  tbody tr:hover { background: var(--tint); }
  .currency { display: flex; align-items: center; gap: 8px; }
  .measurement { display: grid; grid-template-columns: minmax(0, 1fr) 108px; align-items: center; gap: 12px; }
  .measurement strong { font-size: .97rem; }
  .measurement span { display: block; font-size: .77rem; color: var(--muted); }
  svg { width: 100%; min-width: 0; height: 16px; fill: var(--jade); }
  td:last-child svg { fill: var(--violet); }
  summary { cursor: pointer; font-weight: 750; padding: 14px 0; font-size: .9rem; }
  @container (width < 560px) {
    label { max-width: none; }
    .selection { gap: 10px; }
    .source { flex: 0 0 100%; text-align: left; }
    th:first-child { width: 62px; }
    th, th:not(:first-child), td { padding-inline: 3px; }
    .currency :global(svg) { display: none; }
    .measurement { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    .measurement span { font-size: .7rem; }
    .measurement svg { height: 10px; grid-row: 2; }
  }
</style>
