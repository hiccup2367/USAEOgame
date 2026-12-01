import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NASH_CONFIG,
  createNashGame,
  nashReducer,
  summarizeNash,
  type NashState,
  type Personality,
} from './engine';
import {
  bestResponses,
  dominance,
  mixedEquilibrium2x2,
  pureNashEquilibria,
  socialOptima,
  type NormalFormGame,
} from './payoffs';
import { SCENARIOS, findScenario } from './scenarios';

const matchingPennies: NormalFormGame = {
  actions: [
    ['H', 'T'],
    ['H', 'T'],
  ],
  payoffs: [
    [
      [1, -1],
      [-1, 1],
    ],
    [
      [-1, 1],
      [1, -1],
    ],
  ],
};

describe('solution concepts', () => {
  it('prisoner’s dilemma: unique equilibrium differs from the social optimum', () => {
    const pd = findScenario('price-war');
    expect(pureNashEquilibria(pd)).toEqual([[1, 1]]);
    expect(socialOptima(pd)).toEqual({ cells: [[0, 0]], total: 12 });
    expect(dominance(pd, 0, 1)).toBe('strict');
    expect(dominance(pd, 1, 1)).toBe('strict');
    expect(dominance(pd, 0, 0)).toBeNull();
  });

  it('stag hunt has two pure equilibria and a mixed one', () => {
    const sh = findScenario('study-group');
    expect(pureNashEquilibria(sh)).toEqual([
      [0, 0],
      [1, 1],
    ]);
    const mixed = mixedEquilibrium2x2(sh)!;
    expect(mixed.p).toBeCloseTo(0.6);
    expect(mixed.q).toBeCloseTo(0.6);
  });

  it('matching pennies has no pure equilibrium but a 50/50 mixed one', () => {
    expect(pureNashEquilibria(matchingPennies)).toEqual([]);
    expect(mixedEquilibrium2x2(matchingPennies)).toEqual({ p: 0.5, q: 0.5 });
    expect(bestResponses(matchingPennies, 1, 0)).toEqual([1]);
  });

  it('every bundled scenario is a well-formed symmetric game', () => {
    for (const s of SCENARIOS) {
      expect(s.payoffs.length).toBe(s.actions[0].length);
      for (let r = 0; r < 2; r++)
        for (let c = 0; c < 2; c++) expect(s.payoffs[r]![c]![0]).toBe(s.payoffs[c]![r]![1]);
      expect(pureNashEquilibria(s).length).toBeGreaterThan(0);
    }
  });
});

function play(personality: Personality, moves: (s: NashState) => number, scenarioId = 'price-war') {
  let s = createNashGame({ seed: 3, ...DEFAULT_NASH_CONFIG, scenarioId, personality });
  while (s.phase !== 'results') {
    if (s.phase === 'choose') s = nashReducer(s, { type: 'choose', action: moves(s) });
    else if (s.phase === 'reveal') s = nashReducer(s, { type: 'continue' });
    else if (s.phase === 'talk') {
      s = nashReducer(s, { type: 'say', message: 'promise' });
      s = nashReducer(s, { type: 'next' });
    }
  }
  return s;
}

describe('repeated game', () => {
  it('tit-for-tat mirrors the player with a one-round lag', () => {
    const s = play('tit-for-tat', (st) => (st.round % 2 === 0 ? 1 : 0));
    s.history.slice(1).forEach((r, i) => expect(r.opponent).toBe(s.history[i]!.player));
    expect(s.history[0]!.opponent).toBe(0);
  });

  it('grim trigger never forgives', () => {
    const s = play('grim', (st) => (st.round === 2 ? 1 : 0));
    expect(s.history.slice(3).every((r) => r.opponent === 1)).toBe(true);
    expect(s.history.slice(0, 3).every((r) => r.opponent === 0)).toBe(true);
  });

  it('sneaky betrays trusting players and always defects at the end', () => {
    const s = play('sneaky', () => 0);
    expect(s.history[s.history.length - 1]!.opponent).toBe(1);
    expect(summarizeNash(s).opponentPromisesKept.kept).toBeLessThan(
      summarizeNash(s).opponentPromisesKept.made,
    );
  });

  it('mutual cooperation reaches the social optimum total', () => {
    const s = play('tit-for-tat', () => 0);
    const sum = summarizeNash(s);
    expect(sum.playerTotal + sum.opponentTotal).toBe(sum.bestPossibleTotal);
    expect(sum.bestPossibleTotal).toBeGreaterThan(sum.equilibriumTotal);
    expect(sum.playerCooperationRate).toBe(1);
  });

  it('runs exactly the configured number of rounds and rejects bad input', () => {
    const s = play('pavlov', (st) => (st.round % 3 === 0 ? 1 : 0));
    expect(s.history).toHaveLength(DEFAULT_NASH_CONFIG.rounds);
    const fresh = createNashGame({ seed: 1, ...DEFAULT_NASH_CONFIG });
    expect(nashReducer(fresh, { type: 'choose', action: 7 })).toBe(fresh);
    expect(nashReducer(fresh, { type: 'next' })).toBe(fresh);
  });

  it('every personality completes a game in every scenario', () => {
    for (const sc of SCENARIOS)
      for (const p of ['tit-for-tat', 'grim', 'generous', 'pavlov', 'sneaky'] as const) {
        const s = play(p, (st) => st.round % 2, sc.id);
        expect(s.phase).toBe('results');
      }
  });
});
