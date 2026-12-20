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

test('USD sales use both original quotation ratios, including cross-currency costs and returns', () => {
  const buy = { assetPerEuro: '1.10', settlementPerEuro: '0.9900' };
  const sell = { assetPerEuro: '1.20', settlementPerEuro: '0.8000' };
  const sale = liquidation('110', '132', buy, sell)!;
  expect(sale).toMatchObject({
    cost: 99, constant: 118.8, proceeds: 88, assetGain: 19.8, currencyEffect: -30.8, gain: -11
  });
  expect(Number(sale.returnRate)).toBe(-0.1111);
  expect(Number(sale.breakEvenRate)).toBe(0.35);
  expect(liquidation('110', '132', buy, { ...sell, settlementPerEuro: '0' })).toBeNull();
  expect(liquidation('110', '132', { assetPerEuro: '1.10', settlementPerEuro: '1' }, { assetPerEuro: '1.20', settlementPerEuro: '1' }))
    .toMatchObject({ cost: 100, proceeds: 110, currencyEffect: -10, gain: 10 });
});

test('the asset can be quoted in any currency, including EUR, without rounding the cross', () => {
  const entry = { assetPerEuro: '1', settlementPerEuro: '10.0000' };
  const exit = { assetPerEuro: '1', settlementPerEuro: '12.5000' };
  const sale = liquidation('100', '120', entry, exit)!;
  expect(sale).toMatchObject({ cost: 1000, constant: 1200, proceeds: 1500, assetGain: 200, currencyEffect: 300, gain: 500 });
  expect(Number(sale.returnRate)).toBe(0.5);
  expect(Number(sale.breakEvenRate)).toBe(-0.2);
  expect(liquidation('100', '120', { ...entry, assetPerEuro: '0' }, exit)).toBeNull();
});

test('yen proceeds round directly to whole units, not first to cents', () => {
  const sale = liquidation('1', '1', { assetPerEuro: '2', settlementPerEuro: '201.99' },
    { assetPerEuro: '2', settlementPerEuro: '200.99' })!;
  // Exact cost 100.995, proceeds 100.495 and loss 0.5.
  expect(Number(sale.amount('cost', 0))).toBe(101);
  expect(Number(sale.amount('proceeds', 0))).toBe(100);
  expect(Number(sale.amount('gain', 0))).toBe(-1);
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
