import { expect, test } from 'vitest';
import { cofer, reserveTiles } from '../src/lib/reserves.ts';

test('IMF COFER 2026-Q3 keeps the published world shares, including the imputed portion only once', () => {
  expect(cofer).toMatchObject({
    year: 2026, quarter: 3, publishedAt: '2026-12-18T14:00:00Z',
    totalUsd: 13063411494750, imputedShare: 10.89
  });
  expect(reserveTiles.map(t => [t.code, t.share])).toEqual([
    ['USD', 56.3319969177246], ['EUR', 20.603157043457], ['OTHC', 5.69043397903442],
    ['JPY', 5.50307655334473], ['GBP', 4.66803312301636], ['CAD', 2.50968527793884],
    ['AUD', 2.38904190063477], ['CNY', 2.05988264083862], ['CHF', 0.244691804051399]
  ]);
  expect(reserveTiles.reduce((sum, t) => sum + t.share, 0)).toBeCloseTo(100, 5);
  expect(reserveTiles.reduce((sum, t) => sum + Math.round(t.share * 100), 0)).toBe(9999);
});

test('the mosaic covers the full rectangle without overlap or a minimum area for small shares', () => {
  const total = reserveTiles.reduce((sum, t) => sum + t.share, 0);
  for (const [i, a] of reserveTiles.entries()) {
    expect(a.x >= 0 && a.y >= 0 && a.width > 0 && a.height > 0).toBe(true);
    expect(a.x + a.width).toBeLessThanOrEqual(524 + 1e-10);
    expect(a.y + a.height).toBeLessThanOrEqual(424 + 1e-10);
    expect(a.width * a.height / (524 * 424)).toBeCloseTo(a.share / total, 12);
    for (const b of reserveTiles.slice(0, i)) {
      const dx = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const dy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(Math.min(dx, dy)).toBeLessThan(1e-10);
    }
  }
});
