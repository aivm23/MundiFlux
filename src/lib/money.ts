import { units, type Currency, type Quotes } from './fx.ts';

export function currencyPlaces(currency: Currency) {
  return currency === 'JPY' ? 0 : 2;
}

// Preserve decimal inputs without rounding intermediate values or inverting a float.
export function fraction(value: number) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, decimals = ''] = mantissa.split('.');
  const scale = decimals.length - Number(exponent);
  return [BigInt(whole + decimals) * 10n ** BigInt(Math.max(0, -scale)), 10n ** BigInt(Math.max(0, scale))];
}

export const amountPattern = /^(?:\d+|\d*[.,]\d{1,2})$/;

export function amount(value: string | number) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? fraction(value) : null;
  const input = value.trim();
  if (!amountPattern.test(input)) return null;
  const [integer, decimals = ''] = input.split(/[.,]/);
  const n = Number(integer + decimals.padEnd(2, '0'));
  return Number.isSafeInteger(n) ? [BigInt(n), 100n] : null;
}

// Signed decimal for Intl, rounded once with ties away from zero.
export function decimal(n: bigint, d: bigint, places: 0 | 2 | 4) {
  const magnitude = (n < 0n ? -n : n) * 10n ** BigInt(places);
  const rounded = (2n * magnitude + d) / (2n * d);
  return `${n < 0n ? -rounded : rounded}e-${places}` as `${number}`;
}

// The ECB quotes share a scale; cancel it before rounding in the target currency.
export function convert(value: string, quotes: Quotes, from: Currency, to: Currency) {
  const input = amount(value);
  if (!input) return null;
  const source = units(quotes[from]), target = units(quotes[to]);
  return decimal(input[0] * target, input[1] * source, currencyPlaces(to));
}
