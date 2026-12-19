<script lang="ts">
  import { cofer, mosaic, reserveTiles } from '../../../lib/reserves.ts';
  import { ui } from '../../../lib/i18n.ts';

  const { t, date, locale, names } = $derived(ui());
  const copy = $derived(t.reserves);
  const percent = $derived(new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2 }));
</script>

<section aria-labelledby="reserves-title">
  <div class="period">{copy.period(cofer.year, cofer.quarter)}</div>
  <div class="title">
    <h2 id="reserves-title">{copy.title}</h2>
    <strong>{copy.total(cofer.totalUsd)}</strong>
  </div>
  <p>{copy.scope}</p>

  <!-- Each tile and its row are one native radio label, including before hydration. -->
  <div class="composition" role="radiogroup" aria-labelledby="reserves-title">
    <p class="guide">{copy.select}</p>
    {#each reserveTiles as { code, share, x, y, width, height }}
      {@const other = code === 'OTHC'}
      {@const name = other ? copy.others : names.of(code)}
      {@const value = percent.format(share / 100)}
      {@const large = width > 180}
      {@const showShare = width > 100 && height > 75}
      <label>
        <span class="row">
          <input type="radio" name="reserve" value={code} />
          {#if !other}<b>{code}</b>{/if}
          <span class:other>{name}</span>
          <strong>{value}</strong>
        </span>
        <svg aria-hidden="true" width={mosaic.width} height={mosaic.height}
          viewBox="0 0 {mosaic.width} {mosaic.height}" preserveAspectRatio="none">
          <rect {x} {y} {width} {height} />
          {#if height > 32}
            <g transform="translate({x + width / 2} {y + height / 2})" class:large>
              <text y={showShare ? (large ? -21 : -12) : 0}>{other ? copy.other : code}</text>
              {#if showShare}<text class="share" y={large ? 20 : 13}>{value}</text>{/if}
            </g>
          {/if}
        </svg>
        <span class="choice" aria-hidden="true">{name} · {value}</span>
      </label>
    {/each}
  </div>

  <details>
    <summary>{copy.method}</summary>
    <p>{copy.limits}</p>
    <p>{copy.imputed(percent.format(cofer.imputedShare / 100))} {copy.rounding}</p>
  </details>
  <p class="source">
    {t.source}: <a href={cofer.source}>{copy.source} · COFER</a>.
    {copy.published} <time datetime={cofer.publishedAt}>{date(cofer.publishedAt)}</time>.
    {copy.credit} <a href="https://www.imf.org/en/about/copyright-and-terms">{copy.terms}</a>.
  </p>
</section>

<style>
  section { margin-top: 30px; border-top: 1px solid var(--hair); padding-top: 32px; }
  .period { font-size: .82rem; letter-spacing: .08em; text-transform: uppercase; color: var(--violet); font-weight: 800; }
  .title { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: space-between; gap: 6px 20px; margin-block: 6px; }
  h2 { font-size: clamp(1.5rem, 2.3vw, 2rem); line-height: 1.2; text-wrap: balance; }
  .title strong { font-size: 1.2rem; letter-spacing: -.03em; }
  p { color: var(--muted); font-size: .91rem; line-height: 1.6; }
  .composition { display: grid; grid-template-columns: 1.12fr 1fr; grid-template-rows: repeat(9, auto); column-gap: 4%; margin: 24px 0 16px; }
  label { display: contents; }
  label:nth-of-type(1) { --tile: #096662; }
  label:nth-of-type(2) { --tile: #5745bd; }
  label:nth-of-type(3) { --tile: #52647b; }
  label:nth-of-type(4) { --tile: #226399; }
  label:nth-of-type(5) { --tile: #864681; }
  label:nth-of-type(6) { --tile: #855220; }
  label:nth-of-type(7) { --tile: #217085; }
  label:nth-of-type(8) { --tile: #414985; }
  label:nth-of-type(9) { --tile: #a05540; }
  .row { grid-column: 2; display: grid; align-items: center; grid-template-columns: 16px 3em 1fr auto; gap: 12px; min-height: 44px; padding: 5px 12px; border-bottom: 1px solid var(--hair); cursor: pointer; }
  .row span { font-size: .9rem; color: var(--muted); }
  .row span::first-letter, .choice::first-letter { text-transform: uppercase; }
  .other { grid-column: 2 / 4; }
  .row strong { letter-spacing: -.02em; }
  input { appearance: none; margin: 0; width: 16px; height: 16px; border-radius: 4px; background: var(--tile); cursor: pointer; }
  input:checked { outline: 2px solid var(--ink); outline-offset: 2px; }
  .row:has(:focus-visible) { outline: 2px solid var(--violet); outline-offset: 2px; }
  label:hover .row, .row:has(:checked) { background: var(--tint); }
  svg { grid-area: 1 / 1 / -2 / 2; align-self: center; width: 100%; height: auto; pointer-events: none; }
  rect { pointer-events: fill; fill: var(--tile); stroke: var(--surface); stroke-width: 2; cursor: pointer; }
  label:hover rect, label:has(:checked) rect { stroke: var(--ink); stroke-width: 4; }
  label:has(:checked) svg { z-index: 1; }
  text { text-anchor: middle; dominant-baseline: central; fill: white; font-size: 18px; font-weight: 750; }
  .large text { font-size: 24px; }
  .large .share { font-size: 40px; letter-spacing: -.03em; }
  .guide, .choice { grid-area: -2 / 1 / -1 / 2; text-align: center; align-self: center; padding: 8px 0; }
  .choice { display: none; font-weight: 750; }
  label:has(:checked) .choice { display: block; }
  .composition:has(:checked) .guide { visibility: hidden; }
  details { margin-block: 8px; }
  summary { cursor: pointer; font-size: .92rem; font-weight: 750; padding-block: 10px; }
  details p { max-width: 85ch; margin-bottom: 8px; }
  .source { font-size: .81rem; }
  a { color: var(--ink); font-weight: 700; }
  @media (max-width: 760px) {
    .composition { grid-template-columns: 1fr; grid-template-rows: auto auto; }
    .row { grid-column: 1; gap: 8px; font-size: .9rem; padding-inline: 6px; }
    .row span { font-size: .82rem; }
  }
  @media (forced-colors: active) {
    input { appearance: auto; }
    rect { fill: Canvas; stroke: CanvasText; }
    label:has(:checked) rect { stroke: Highlight; }
    text { fill: CanvasText; }
  }
</style>
