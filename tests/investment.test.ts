import { expect, test } from 'vitest';
import { liquidation, purchaseSession } from '../src/lib/investment.ts';

test('liquidation separates the asset at the entry rate and the full FX effect', () => {
  const result = liquidation(10_000, 12_000, 0.95, 0.90)!;
  expect(result.cost).toBe(9_500);
  expect(result.constant).toBe(11_400);
  expect(result.proceeds).toBe(10_800);
  expect(result.assetGain).toBe(1_900);
  expect(result.currencyEffect).toBe(-600);
  expect(result.gain).toBe(1_300);
  expect(result.factor).toBeCloseTo(1.136842105263158, 12);
});

test('the total rounds half a cent away from zero without subtracting rounded euro amounts', () => {
  const euro = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' });
  const sale = liquidation(100, 100.05, 0.95, 0.90)!;
  expect(euro.format(sale.gain)).toBe('-€4.96');
  expect(euro.format(sale.proceeds)).toBe('€90.05');
  expect(euro.format(sale.assetGain)).toBe('€0.05');
  expect(euro.format(sale.currencyEffect)).toBe('-€5.00');
});

test('FX compensation uses the reciprocal; cash in euros has no FX effect', () => {
  const asset = liquidation(60, 66, 1, 0.8)!;
  const cash = liquidation(40, 40, 1, 1)!;
  expect(asset.factor).toBeCloseTo(0.88, 12);
  expect(asset.currencyEffect / asset.cost).toBeCloseTo(-0.22, 12);
  expect(asset.breakEvenFactor).toBe(1.25);
  expect(liquidation(60, 60 * asset.breakEvenFactor, 1, 0.8)!.gain).toBe(0);
  expect(cash.currencyEffect).toBe(0);
  expect((asset.gain + cash.gain) / (asset.cost + cash.cost)).toBeCloseTo(-0.072, 12);
});

test('a full loss is valid, but nonpositive costs, negative values and invalid rates are not', () => {
  expect(liquidation(10, 0, 0.9, 1.1)).toMatchObject({ proceeds: 0, assetGain: -9, currencyEffect: 0, gain: -9, factor: 0 });
  for (const [initial, current, entry, exit] of [
    [0, 1, 1, 1], [1, -1, 1, 1], [1, 1, 0, 1], [1, 1, 1, 0],
    [1, NaN, 1, 1], [1, Infinity, 1, 1], [1, Number.MAX_VALUE, 1, 2]
  ]) {
    expect(liquidation(initial, current, entry, exit)).toBeNull();
  }
});

test('use the actual session or a known closure, never cross a missing business day', () => {
  const days = ['2023-01-06', '2023-01-09', '2023-01-12', '2023-01-16'];
  expect(purchaseSession(days, '2023-01-06')).toBe(0);
  expect(purchaseSession(days, '2023-01-08')).toBe(0);
  expect(purchaseSession(days, '2023-01-16')).toBe(3);
  for (const day of ['2023-01-05', '2023-01-10', '2023-01-14', '2023-01-17', '2023-01-1']) {
    expect(purchaseSession(days, day)).toBeNull();
  }
});
