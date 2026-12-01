import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FACTORY_PARAMS as P,
  marginalDamage,
  marginalPrivateCost,
  pigouvianTax,
  privateOptimum,
  profit,
  socialOptimum,
  socialValue,
} from './economics';
import {
  DEFAULT_FACTORY_CONFIG,
  createFactoryGame,
  factoryReducer,
  summarizeFactory,
  taxRateFor,
  type FactoryConfig,
  type FactoryState,
} from './engine';

describe('factory economics', () => {
  it('private optimum sets price equal to private marginal cost', () => {
    const q = privateOptimum(P, 0);
    expect(q).toBe(9);
    expect(marginalPrivateCost(P, q - 0.5, 0)).toBeLessThanOrEqual(P.price);
  });

  it('social optimum is lower because it counts the damage', () => {
    expect(socialOptimum(P, 0)).toBe(6);
    expect(socialValue(P, 6, 0)).toBeGreaterThan(socialValue(P, 9, 0));
    expect(marginalDamage(P, 0)).toBe(6);
  });

  it('a Pigouvian tax makes the selfish choice the social one', () => {
    for (const tech of [0, 1, 2] as const) {
      expect(privateOptimum(P, tech, pigouvianTax(P))).toBe(socialOptimum(P, tech));
    }
  });

  it('clean tech does not pay privately without a tax, but does with one', () => {
    const gainNoTax = profit(P, privateOptimum(P, 1), 1) - profit(P, privateOptimum(P, 0), 0);
    expect(gainNoTax).toBeLessThan(0);
    const t = pigouvianTax(P);
    const gainTax =
      profit(P, privateOptimum(P, 1, t), 1, t) - profit(P, privateOptimum(P, 0, t), 0, t);
    expect(gainTax).toBeGreaterThan(0);
  });
});

const cfg = (over: Partial<FactoryConfig> = {}): FactoryConfig => ({
  seed: 9,
  ...DEFAULT_FACTORY_CONFIG,
  ...over,
});

function playAll(
  s: FactoryState,
  output: (s: FactoryState) => number,
  upgradeAt?: number,
): FactoryState {
  while (s.step !== 'results') {
    if (s.step === 'decide') {
      if (s.round === upgradeAt) s = factoryReducer(s, { type: 'upgrade' });
      s = factoryReducer(s, { type: 'setOutput', output: output(s) });
      s = factoryReducer(s, { type: 'produce' });
    } else s = factoryReducer(s, { type: 'continue' });
  }
  return s;
}

describe('factory game', () => {
  it('applies the tax only from the configured round', () => {
    const c = cfg();
    expect(taxRateFor(c, 0)).toBe(0);
    expect(taxRateFor(c, 5)).toBe(6);
    expect(taxRateFor(cfg({ taxFromRound: null }), 8)).toBe(0);
    expect(taxRateFor(cfg({ taxRate: 2 }), 6)).toBe(2);
  });

  it('pollution falls once the tax arrives', () => {
    const s = playAll(createFactoryGame(cfg()), () => 9);
    const sum = summarizeFactory(s);
    expect(sum.pollutionWithTax).toBeLessThan(sum.pollutionBeforeTax);
  });

  it('welfare accounting balances: profit + tax - damage', () => {
    const s = playAll(createFactoryGame(cfg()), () => 7, 3);
    for (const r of s.history) {
      const profits = r.firms.reduce((a, f) => a + f.profit + f.tax, 0);
      expect(r.welfare).toBeCloseTo(profits - r.damage);
    }
    const sum = summarizeFactory(s);
    expect(sum.socialBenchmark).toBeGreaterThan(sum.marketBenchmark);
  });

  it('upgrading costs cash once and lowers emissions', () => {
    let s = createFactoryGame(cfg({ techFromRound: 0 }));
    const cash = s.factories[0]!.cash;
    s = factoryReducer(s, { type: 'upgrade' });
    expect(s.factories[0]!.tech).toBe(1);
    expect(s.factories[0]!.cash).toBe(cash - P.upgradeCost[1]);
    s = factoryReducer(s, { type: 'setOutput', output: 8 });
    s = factoryReducer(s, { type: 'produce' });
    expect(s.history[0]!.firms[0]!.pollution).toBe(4);
    expect(s.factories[0]!.cash).toBeCloseTo(cash - 25 + profit(P, 8, 1) + 0 - 0 + 0);
  });

  it('refuses upgrades before clean tech is available or without cash', () => {
    const s = createFactoryGame(cfg({ techFromRound: 3 }));
    expect(factoryReducer(s, { type: 'upgrade' })).toBe(s);
    const broke = createFactoryGame(cfg({ techFromRound: 0, startingCash: 0 }));
    expect(factoryReducer(broke, { type: 'upgrade' })).toBe(broke);
  });

  it('clamps output to the allowed range', () => {
    const s = factoryReducer(createFactoryGame(cfg()), { type: 'setOutput', output: 99 });
    expect(s.plannedOutput).toBe(P.maxOutput);
  });
});
