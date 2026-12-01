/**
 * Production possibilities for a two-good, one-factor (labour) Ricardian model.
 * All functions are pure and work on plain data, so they double as a
 * reference implementation for the lesson.
 */

/** Two values, one per good. Index 0 is the first good, index 1 the second. */
export type Pair<T> = readonly [T, T];
export type GoodIndex = 0 | 1;
export type Bundle = Pair<number>;

export interface Producer {
  /** Workers available. */
  readonly workers: number;
  /** Units of each good one worker makes per round. */
  readonly productivity: Pair<number>;
}

export const other = (g: GoodIndex): GoodIndex => (g === 0 ? 1 : 0);

/** Output if every worker makes the same good. */
export const maxOutput = (p: Producer): Bundle => [
  p.workers * p.productivity[0],
  p.workers * p.productivity[1],
];

/** Output with `onFirst` workers on good 0 and the rest on good 1. */
export function produce(p: Producer, onFirst: number): Bundle {
  const w = Math.max(0, Math.min(p.workers, Math.round(onFirst)));
  return [w * p.productivity[0], (p.workers - w) * p.productivity[1]];
}

/**
 * Opportunity cost of one unit of good `g`, measured in units of the other
 * good that must be given up. With linear PPFs this is constant.
 */
export const opportunityCost = (p: Producer, g: GoodIndex): number =>
  p.productivity[other(g)] / p.productivity[g];

/** Indices of producers with the highest productivity in `g` (absolute advantage). */
export function absoluteAdvantage(producers: readonly Producer[], g: GoodIndex): number[] {
  const best = Math.max(...producers.map((p) => p.productivity[g]));
  return producers.flatMap((p, i) => (p.productivity[g] === best ? [i] : []));
}

/** Indices of producers with the lowest opportunity cost of `g` (comparative advantage). */
export function comparativeAdvantage(producers: readonly Producer[], g: GoodIndex): number[] {
  const costs = producers.map((p) => opportunityCost(p, g));
  const best = Math.min(...costs);
  return costs.flatMap((c, i) => (Math.abs(c - best) < 1e-9 ? [i] : []));
}

/**
 * Wellbeing score from a bundle: the geometric mean of the two goods. It
 * rewards balance (nobody wants 40 apples and no oranges) and is the standard
 * Cobb-Douglas utility with equal weights.
 */
export const wellbeing = (b: Bundle): number => Math.sqrt(Math.max(0, b[0]) * Math.max(0, b[1]));

/** Best bundle a producer can reach alone (no trade), with whole workers. */
export function autarkyAllocation(p: Producer): { onFirst: number; bundle: Bundle } {
  let best = { onFirst: 0, bundle: produce(p, 0) };
  for (let w = 1; w <= p.workers; w++) {
    const b = produce(p, w);
    if (wellbeing(b) > wellbeing(best.bundle)) best = { onFirst: w, bundle: b };
  }
  return best;
}

/**
 * True when a bundle lies strictly outside the producer’s own PPF, which is
 * only possible through trade. This is the visual proof of gains from trade.
 */
export function isBeyondPpf(p: Producer, b: Bundle): boolean {
  const [m0, m1] = maxOutput(p);
  return b[0] / m0 + b[1] / m1 > 1 + 1e-9;
}

/**
 * The fewest units of the other good a producer should accept for giving
 * away `qty` of good `g`. Below this, making the other good yourself is cheaper.
 */
export const breakEvenPrice = (p: Producer, g: GoodIndex, qty: number): number =>
  qty * opportunityCost(p, g);
