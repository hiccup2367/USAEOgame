export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

export const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : sum(xs) / xs.length);

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** Round to `dp` decimal places without floating-point noise like 0.30000000000000004. */
export const round = (x: number, dp = 2): number => {
  const f = 10 ** dp;
  return Math.round((x + Number.EPSILON) * f) / f;
};

/** [0, 1, ..., n-1] */
export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** Index of the maximum by a scoring function. Ties resolve to the first index. */
export function argmax<T>(items: readonly T[], score: (item: T, index: number) => number): number {
  let best = -1;
  let bestScore = -Infinity;
  items.forEach((item, i) => {
    const s = score(item, i);
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  return best;
}

/**
 * Split an integer `total` across claimants in proportion to their weights,
 * never exceeding each claimant’s own request, using the largest-remainder
 * method so the parts are integers that add up exactly.
 */
export function proportionalSplit(total: number, requests: readonly number[]): number[] {
  const asked = sum(requests);
  if (asked <= total) return requests.slice();
  if (asked === 0) return requests.map(() => 0);
  const exact = requests.map((r) => (r / asked) * total);
  const floors = exact.map(Math.floor);
  let left = total - sum(floors);
  const order = exact
    .map((x, i) => ({ i, rem: x - Math.floor(x) }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (floors[i]! < requests[i]!) {
      floors[i]! += 1;
      left -= 1;
    }
  }
  return floors;
}
