/**
 * One factory’s economics. Cost is quadratic so marginal cost rises with
 * output, which gives clean, integer-friendly private and social optima.
 *
 *   cost(q)           = (a + techMc) q + b q^2
 *   private MC        = a + techMc + 2bq
 *   marginal damage   = d * e(tech)        (per unit of output)
 *   social MC         = private MC + marginal damage
 */

export type TechLevel = 0 | 1 | 2;

export interface FactoryParams {
  readonly price: number;
  readonly costLinear: number;
  readonly costQuadratic: number;
  /** Damage to the whole class per unit of pollution. */
  readonly damagePerPollution: number;
  /** Pollution per unit of output, by tech level. */
  readonly emission: readonly [number, number, number];
  /** Extra cost per unit of output, by tech level. */
  readonly techMarginalCost: readonly [number, number, number];
  /** One-time cost to reach each level from the one below. */
  readonly upgradeCost: readonly [number, number, number];
  readonly maxOutput: number;
}

export const DEFAULT_FACTORY_PARAMS: FactoryParams = {
  price: 20,
  costLinear: 2,
  costQuadratic: 1,
  damagePerPollution: 6,
  emission: [1, 0.5, 0.2],
  techMarginalCost: [0, 1, 2],
  upgradeCost: [0, 25, 30],
  maxOutput: 12,
};

export const productionCost = (p: FactoryParams, q: number, tech: TechLevel): number =>
  (p.costLinear + p.techMarginalCost[tech]) * q + p.costQuadratic * q * q;

export const pollution = (p: FactoryParams, q: number, tech: TechLevel): number =>
  p.emission[tech] * q;

export const marginalPrivateCost = (p: FactoryParams, q: number, tech: TechLevel): number =>
  p.costLinear + p.techMarginalCost[tech] + 2 * p.costQuadratic * q;

export const marginalDamage = (p: FactoryParams, tech: TechLevel): number =>
  p.damagePerPollution * p.emission[tech];

/** Profit after a per-unit-of-pollution tax. */
export const profit = (p: FactoryParams, q: number, tech: TechLevel, tax = 0): number =>
  p.price * q - productionCost(p, q, tech) - tax * pollution(p, q, tech);

/**
 * Whole-unit output that maximizes profit, optionally also charging the firm
 * `internalize` (0..1) of the damage it causes. 0 = what a selfish firm does,
 * 1 = what a planner who counts everyone’s health would choose.
 */
export function bestOutput(p: FactoryParams, tech: TechLevel, tax = 0, internalize = 0): number {
  let best = 0;
  let bestValue = -Infinity;
  for (let q = 0; q <= p.maxOutput; q++) {
    const v = profit(p, q, tech, tax) - internalize * p.damagePerPollution * pollution(p, q, tech);
    if (v > bestValue + 1e-9) {
      bestValue = v;
      best = q;
    }
  }
  return best;
}

export const privateOptimum = (p: FactoryParams, tech: TechLevel, tax = 0): number =>
  bestOutput(p, tech, tax, 0);

export const socialOptimum = (p: FactoryParams, tech: TechLevel): number =>
  bestOutput(p, tech, 0, 1);

/** Social welfare one firm creates in a round: profit minus the full damage it causes. */
export const socialValue = (p: FactoryParams, q: number, tech: TechLevel): number =>
  profit(p, q, tech) - p.damagePerPollution * pollution(p, q, tech);

/** The Pigouvian tax: charge exactly the external damage per unit of pollution. */
export const pigouvianTax = (p: FactoryParams): number => p.damagePerPollution;
