/**
 * Supply and demand built from individual reservation prices, exactly how a
 * classroom double auction defines them: each buyer’s value is one step of
 * the demand curve and each seller’s cost is one step of the supply curve.
 */

export const quantityDemanded = (values: readonly number[], price: number): number =>
  values.filter((v) => v >= price).length;

export const quantitySupplied = (costs: readonly number[], price: number): number =>
  costs.filter((c) => c <= price).length;

export interface Equilibrium {
  readonly quantity: number;
  /** Any price in [priceLow, priceHigh] clears the market. */
  readonly priceLow: number;
  readonly priceHigh: number;
  readonly priceMid: number;
  /** Total gains from trade if exactly the efficient trades happen. */
  readonly maxSurplus: number;
}

export function equilibrium(values: readonly number[], costs: readonly number[]): Equilibrium {
  const v = values.slice().sort((a, b) => b - a);
  const c = costs.slice().sort((a, b) => a - b);
  let q = 0;
  while (q < v.length && q < c.length && v[q]! >= c[q]!) q++;
  if (q === 0) {
    const lo = c[0] ?? 0;
    const hi = v[0] ?? 0;
    return { quantity: 0, priceLow: hi, priceHigh: lo, priceMid: (lo + hi) / 2, maxSurplus: 0 };
  }
  const priceLow = Math.max(c[q - 1]!, v[q] ?? -Infinity);
  const priceHigh = Math.min(v[q - 1]!, c[q] ?? Infinity);
  let maxSurplus = 0;
  for (let i = 0; i < q; i++) maxSurplus += v[i]! - c[i]!;
  return { quantity: q, priceLow, priceHigh, priceMid: (priceLow + priceHigh) / 2, maxSurplus };
}

export type Imbalance =
  | { readonly kind: 'shortage'; readonly amount: number }
  | { readonly kind: 'surplus'; readonly amount: number }
  | { readonly kind: 'balanced' };

/** What happens if the price were stuck at `price` (e.g. a price ceiling or floor). */
export function imbalanceAt(
  values: readonly number[],
  costs: readonly number[],
  price: number,
): Imbalance {
  const d = quantityDemanded(values, price);
  const s = quantitySupplied(costs, price);
  if (d > s) return { kind: 'shortage', amount: d - s };
  if (s > d) return { kind: 'surplus', amount: s - d };
  return { kind: 'balanced' };
}

/** Points for drawing a step curve: one horizontal segment per unit. */
export function stepCurve(
  prices: readonly number[],
  direction: 'demand' | 'supply',
): { q: number; p: number }[] {
  const sorted = prices.slice().sort((a, b) => (direction === 'demand' ? b - a : a - b));
  const pts: { q: number; p: number }[] = [];
  sorted.forEach((p, i) => {
    pts.push({ q: i, p }, { q: i + 1, p });
  });
  return pts;
}
