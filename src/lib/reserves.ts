// Source: International Monetary Fund, COFER. IMF data terms apply, not the code license.
// https://www.imf.org/en/about/copyright-and-terms · SDMX keys in docs/05-data-sources.md
export const cofer = {
  source: 'https://data.imf.org/en/datasets/IMF.STA%3ACOFER',
  year: 2026, quarter: 3, publishedAt: '2026-12-18T14:00:00Z',
  totalUsd: 13063411494750, imputedShare: 10.89,
  // G001.AFXRA.CI_*.SHRO_PT.Q, percentages of the world total.
  shares: {
    USD: 56.3319969177246, EUR: 20.603157043457, JPY: 5.50307655334473,
    GBP: 4.66803312301636, CAD: 2.50968527793884, AUD: 2.38904190063477,
    CNY: 2.05988264083862, CHF: 0.244691804051399, OTHC: 5.69043397903442
  }
} as const;

export const mosaic = { width: 524, height: 424 };
type Entry = { code: string; share: number };
type Tile = Entry & { x: number; y: number; width: number; height: number };

// Keep descending order. Cut the longer side at the group boundary closest to half the weight.
function partition(entries: Entry[], x: number, y: number, width: number, height: number): Tile[] {
  if (entries.length === 1) return [{ ...entries[0], x, y, width, height }];
  const total = entries.reduce((sum, entry) => sum + entry.share, 0);
  let split = 1;
  let weight = entries[0].share;
  while (split < entries.length - 1) {
    const next = weight + entries[split].share;
    if (Math.abs(next - total / 2) >= Math.abs(weight - total / 2)) break;
    weight = next;
    split++;
  }
  const first = entries.slice(0, split);
  const rest = entries.slice(split);
  if (width >= height) {
    const w = width * weight / total;
    return [...partition(first, x, y, w, height), ...partition(rest, x + w, y, width - w, height)];
  }
  const h = height * weight / total;
  return [...partition(first, x, y, width, h), ...partition(rest, x, y + h, width, height - h)];
}

const ranked = Object.entries(cofer.shares).map(([code, share]) => ({ code, share }))
  .sort((a, b) => b.share - a.share);
export const reserveTiles = partition(ranked, 0, 0, mosaic.width, mosaic.height);
