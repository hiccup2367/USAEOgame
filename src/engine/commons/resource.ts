/**
 * Renewable resource dynamics: logistic regrowth with depensation, so a stock
 * that is fished too low recovers much more slowly (the "collapse" zone).
 */

export interface ResourceParams {
  /** Carrying capacity K. */
  readonly capacity: number;
  /** Intrinsic growth rate r. */
  readonly growthRate: number;
  /** Below this share of K, regrowth is throttled. */
  readonly collapseShare: number;
  /** Regrowth multiplier inside the collapse zone. */
  readonly collapsePenalty: number;
}

export const DEFAULT_RESOURCE: ResourceParams = {
  capacity: 100,
  growthRate: 0.6,
  collapseShare: 0.2,
  collapsePenalty: 0.25,
};

export function regrowth(stock: number, p: ResourceParams): number {
  if (stock <= 0) return 0;
  const logistic = p.growthRate * stock * (1 - stock / p.capacity);
  const factor = stock < p.collapseShare * p.capacity ? p.collapsePenalty : 1;
  return Math.max(0, logistic * factor);
}

/** Stock after harvest and regrowth, rounded to whole units and capped at K. */
export function nextStock(stock: number, harvest: number, p: ResourceParams): number {
  const left = Math.max(0, stock - harvest);
  return Math.min(p.capacity, Math.round(left + regrowth(left, p)));
}

/** Maximum sustainable yield of the logistic model: rK/4, taken at K/2. */
export const maxSustainableYield = (p: ResourceParams): number => (p.growthRate * p.capacity) / 4;

/** Harvest that keeps the stock exactly where it is (zero if none would). */
export function sustainableHarvest(stock: number, p: ResourceParams): number {
  let best = 0;
  for (let h = 0; h <= stock; h++) if (nextStock(stock, h, p) >= stock) best = h;
  return best;
}
