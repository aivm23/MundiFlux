import { expect, test } from 'vitest';
import { portfolioImpact } from '../src/lib/exposure.ts';
import { liquidation } from '../src/lib/investment.ts';

// Illustrative positions, each valued in euros. Position size is set by the initial weight.
const stock = liquidation(100, 110, 1, 0.80);
const euros = liquidation(100, 100, 1, 1);

test('60% in a USD asset and 40% in euros: include the asset-FX interaction just once', () => {
  const result = portfolioImpact([{ weight: 0.6, sale: stock }, { weight: 0.4, sale: euros }])!;
  expect(result.asset).toBeCloseTo(0.06, 12);
  expect(result.currency).toBeCloseTo(-0.132, 12);
  expect(result.total).toBeCloseTo(-0.072, 12);
});

test('CHF cash contributes its own currency return, not the USD rate', () => {
  // 44 CHF are worth 40 EUR on entry and 50 EUR on exit.
  const francs = liquidation(44, 44, 1 / 1.1, 1 / 0.88);
  const result = portfolioImpact([{ weight: 0.6, sale: stock }, { weight: 0.4, sale: francs }])!;
  expect(result.asset).toBeCloseTo(0.06, 12);
  expect(result.currency).toBeCloseTo(-0.032, 12);
  expect(result.total).toBeCloseTo(0.028, 12);
});

test('reject missing cash, percentage points, leverage and missing valuations instead of reweighting', () => {
  for (const [asset, cash] of [[0.6, 0.3], [60, 40], [1.1, -0.1]]) {
    expect(portfolioImpact([{ weight: asset, sale: stock }, { weight: cash, sale: euros }])).toBeNull();
  }
  expect(portfolioImpact([{ weight: 1, sale: null }])).toBeNull();
});
