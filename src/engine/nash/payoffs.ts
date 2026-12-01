/**
 * Two-player normal-form games and their solution concepts.
 * Works for any finite action sets, not just 2x2.
 */

export type Cell = readonly [row: number, col: number];
export type Payoff = readonly [row: number, col: number];

export interface NormalFormGame {
  /** actions[0] are the row player’s options, actions[1] the column player’s. */
  readonly actions: readonly [readonly string[], readonly string[]];
  /** payoffs[r][c] = [row payoff, column payoff]. */
  readonly payoffs: readonly (readonly Payoff[])[];
}

export const payoffAt = (g: NormalFormGame, r: number, c: number): Payoff => g.payoffs[r]![c]!;

/** The player’s best responses (there may be ties) to the opponent’s action. */
export function bestResponses(g: NormalFormGame, player: 0 | 1, opponentAction: number): number[] {
  const n = g.actions[player].length;
  const value = (a: number) =>
    player === 0 ? payoffAt(g, a, opponentAction)[0] : payoffAt(g, opponentAction, a)[1];
  let best = -Infinity;
  for (let a = 0; a < n; a++) best = Math.max(best, value(a));
  const out: number[] = [];
  for (let a = 0; a < n; a++) if (value(a) === best) out.push(a);
  return out;
}

/** All pure-strategy Nash equilibria: cells where both are best-responding. */
export function pureNashEquilibria(g: NormalFormGame): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < g.actions[0].length; r++) {
    for (let c = 0; c < g.actions[1].length; c++) {
      if (bestResponses(g, 0, c).includes(r) && bestResponses(g, 1, r).includes(c))
        out.push([r, c]);
    }
  }
  return out;
}

/** Cells that maximize the combined payoff. */
export function socialOptima(g: NormalFormGame): { cells: Cell[]; total: number } {
  let total = -Infinity;
  let cells: Cell[] = [];
  g.payoffs.forEach((row, r) =>
    row.forEach(([a, b], c) => {
      if (a + b > total) {
        total = a + b;
        cells = [[r, c]];
      } else if (a + b === total) cells.push([r, c]);
    }),
  );
  return { cells, total };
}

/** Whether `action` strictly or weakly dominates every alternative for `player`. */
export function dominance(
  g: NormalFormGame,
  player: 0 | 1,
  action: number,
): 'strict' | 'weak' | null {
  const mine = g.actions[player].length;
  const theirs = g.actions[player === 0 ? 1 : 0].length;
  const v = (a: number, o: number) => (player === 0 ? payoffAt(g, a, o)[0] : payoffAt(g, o, a)[1]);
  let strict = true;
  for (let alt = 0; alt < mine; alt++) {
    if (alt === action) continue;
    for (let o = 0; o < theirs; o++) {
      if (v(action, o) < v(alt, o)) return null;
      if (v(action, o) === v(alt, o)) strict = false;
    }
  }
  return strict ? 'strict' : 'weak';
}

/**
 * Fully mixed equilibrium of a 2x2 game, if one exists.
 * `p` = probability the row player plays action 0; `q` = same for column.
 */
export function mixedEquilibrium2x2(g: NormalFormGame): { p: number; q: number } | null {
  if (g.actions[0].length !== 2 || g.actions[1].length !== 2) return null;
  const [a, b] = [payoffAt(g, 0, 0), payoffAt(g, 0, 1)];
  const [c, d] = [payoffAt(g, 1, 0), payoffAt(g, 1, 1)];
  // q makes the row player indifferent; p makes the column player indifferent.
  const qDen = a[0] - b[0] - c[0] + d[0];
  const pDen = a[1] - c[1] - b[1] + d[1];
  if (qDen === 0 || pDen === 0) return null;
  const q = (d[0] - b[0]) / qDen;
  const p = (d[1] - c[1]) / pDen;
  if (p <= 0 || p >= 1 || q <= 0 || q >= 1) return null;
  return { p, q };
}
