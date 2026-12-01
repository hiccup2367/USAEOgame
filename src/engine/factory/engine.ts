import { makeCast } from '../core/cast';
import { mean, sum } from '../core/math';
import type { CastOptions } from '../core/cast';
import { createRng, type Rng } from '../core/rng';
import type { Character } from '../core/types';
import {
  DEFAULT_FACTORY_PARAMS,
  pigouvianTax,
  pollution,
  privateOptimum,
  productionCost,
  profit,
  socialOptimum,
  socialValue,
  type FactoryParams,
  type TechLevel,
} from './economics';

export type Personality = 'maximizer' | 'green' | 'copycat';

export const PERSONALITIES: Readonly<Record<Personality, string>> = {
  maximizer: 'Profit maximizer: produces wherever its own profit peaks.',
  green: 'Green idealist: produces less and upgrades early, even at a cost.',
  copycat: 'Copycat: does whatever the average factory did last round.',
};

export interface FactoryConfig {
  /** The player’s chosen name and mascot. */
  readonly player?: CastOptions;
  readonly seed: number;
  readonly firms: number;
  readonly rounds: number;
  /** Zero-based round from which clean tech can be bought. */
  readonly techFromRound: number;
  /** Zero-based round when the pollution tax starts, or null for no tax. */
  readonly taxFromRound: number | null;
  /** Tax per unit of pollution. 'pigouvian' = equal to marginal damage. */
  readonly taxRate: number | 'pigouvian';
  readonly startingCash: number;
  readonly params: FactoryParams;
}

export const DEFAULT_FACTORY_CONFIG: Omit<FactoryConfig, 'seed'> = {
  firms: 5,
  rounds: 9,
  techFromRound: 2,
  taxFromRound: 5,
  taxRate: 'pigouvian',
  startingCash: 30,
  params: DEFAULT_FACTORY_PARAMS,
};

export interface Factory extends Character {
  readonly personality: Personality | null;
  readonly tech: TechLevel;
  readonly cash: number;
}

export interface FirmResult {
  readonly output: number;
  readonly tech: TechLevel;
  readonly revenue: number;
  readonly productionCost: number;
  readonly upgradeSpend: number;
  readonly tax: number;
  /** Revenue minus production cost, tax and upgrades: what the owner sees. */
  readonly profit: number;
  readonly pollution: number;
}

export interface FactoryRound {
  readonly round: number;
  readonly taxRate: number;
  readonly firms: readonly FirmResult[];
  readonly totalPollution: number;
  /** Health and environment cost to the whole class. */
  readonly damage: number;
  /** Total profit + tax revenue (a transfer back to the class) - damage. */
  readonly welfare: number;
}

export type FactoryStep = 'decide' | 'report' | 'results';

export interface FactoryState {
  readonly config: FactoryConfig;
  readonly seed: number;
  readonly factories: readonly Factory[];
  readonly step: FactoryStep;
  readonly round: number;
  readonly plannedOutput: number;
  /** Upgrade spend the player committed this round (already deducted from cash). */
  readonly upgradeThisRound: number;
  readonly history: readonly FactoryRound[];
}

export type FactoryAction =
  | { type: 'setOutput'; output: number }
  | { type: 'upgrade' }
  | { type: 'produce' }
  | { type: 'continue' };

export const taxRateFor = (config: FactoryConfig, round: number): number => {
  if (config.taxFromRound === null || round < config.taxFromRound) return 0;
  return config.taxRate === 'pigouvian' ? pigouvianTax(config.params) : config.taxRate;
};

export const techAvailable = (config: FactoryConfig, round: number): boolean =>
  round >= config.techFromRound;

export const nextUpgradeCost = (p: FactoryParams, tech: TechLevel): number | null =>
  tech >= 2 ? null : p.upgradeCost[(tech + 1) as TechLevel];

// ---------------------------------------------------------------- setup

export function createFactoryGame(config: FactoryConfig): FactoryState {
  const rng = createRng(config.seed);
  const cast = makeCast(rng, config.firms, config.player);
  const pool = rng.shuffle<Personality>(['maximizer', 'maximizer', 'green', 'copycat']);
  const factories = cast.map((c, i): Factory => ({
    ...c,
    personality: c.isPlayer ? null : pool[(i - 1) % pool.length]!,
    tech: 0,
    cash: config.startingCash,
  }));
  return {
    config,
    seed: rng.state,
    factories,
    step: 'decide',
    round: 0,
    plannedOutput: privateOptimum(config.params, 0),
    upgradeThisRound: 0,
    history: [],
  };
}

// ---------------------------------------------------------------- AI

function aiUpgrade(s: FactoryState, f: Factory): boolean {
  const p = s.config.params;
  const cost = nextUpgradeCost(p, f.tech);
  if (cost === null || f.cash < cost || !techAvailable(s.config, s.round)) return false;
  const next = (f.tech + 1) as TechLevel;
  const roundsLeft = s.config.rounds - s.round;
  switch (f.personality) {
    case 'green':
      return true;
    case 'maximizer': {
      // Myopic: only counts the tax that is in force right now.
      const tax = taxRateFor(s.config, s.round);
      const now = profit(p, privateOptimum(p, f.tech, tax), f.tech, tax);
      const after = profit(p, privateOptimum(p, next, tax), next, tax);
      return (after - now) * roundsLeft > cost;
    }
    case 'copycat': {
      const others = s.factories.filter((o) => o.id !== f.id);
      return others.filter((o) => o.tech > f.tech).length > others.length / 2;
    }
    case null:
      return false;
  }
}

function aiOutput(s: FactoryState, f: Factory, rng: Rng): number {
  const p = s.config.params;
  const tax = taxRateFor(s.config, s.round);
  switch (f.personality) {
    case 'maximizer':
      return privateOptimum(p, f.tech, tax);
    case 'green':
      return Math.min(socialOptimum(p, f.tech) + rng.int(0, 1), privateOptimum(p, f.tech, tax));
    case 'copycat': {
      const last = s.history[s.history.length - 1];
      if (!last) return privateOptimum(p, f.tech, tax);
      const avg = Math.round(mean(last.firms.map((r) => r.output)));
      // Copies the crowd but still responds to a tax it can feel.
      return Math.min(avg, privateOptimum(p, f.tech, tax) + 1);
    }
    case null:
      return 0;
  }
}

// ---------------------------------------------------------------- reducer

export function factoryReducer(s: FactoryState, action: FactoryAction): FactoryState {
  const p = s.config.params;
  switch (action.type) {
    case 'setOutput': {
      if (s.step !== 'decide') return s;
      const q = Math.max(0, Math.min(p.maxOutput, Math.round(action.output)));
      return { ...s, plannedOutput: q };
    }

    case 'upgrade': {
      if (s.step !== 'decide' || !techAvailable(s.config, s.round)) return s;
      const me = s.factories[0]!;
      const cost = nextUpgradeCost(p, me.tech);
      if (cost === null || me.cash < cost) return s;
      const upgraded: Factory = { ...me, tech: (me.tech + 1) as TechLevel, cash: me.cash - cost };
      return {
        ...s,
        factories: [upgraded, ...s.factories.slice(1)],
        upgradeThisRound: s.upgradeThisRound + cost,
      };
    }

    case 'produce': {
      if (s.step !== 'decide') return s;
      const rng = createRng(s.seed);
      const tax = taxRateFor(s.config, s.round);
      const spend: number[] = [];
      const factories = s.factories.map((f, i): Factory => {
        if (f.isPlayer) {
          spend[i] = s.upgradeThisRound;
          return f;
        }
        if (aiUpgrade(s, f)) {
          const cost = nextUpgradeCost(p, f.tech)!;
          spend[i] = cost;
          return { ...f, tech: (f.tech + 1) as TechLevel, cash: f.cash - cost };
        }
        spend[i] = 0;
        return f;
      });
      const stateWithTech = { ...s, factories };
      const results = factories.map((f, i): FirmResult => {
        const q = f.isPlayer ? s.plannedOutput : aiOutput(stateWithTech, f, rng);
        const poll = pollution(p, q, f.tech);
        const revenue = p.price * q;
        const cost = productionCost(p, q, f.tech);
        const taxPaid = tax * poll;
        return {
          output: q,
          tech: f.tech,
          revenue,
          productionCost: cost,
          upgradeSpend: spend[i]!,
          tax: taxPaid,
          profit: revenue - cost - taxPaid - spend[i]!,
          pollution: poll,
        };
      });
      const totalPollution = sum(results.map((r) => r.pollution));
      const damage = p.damagePerPollution * totalPollution;
      const welfare = sum(results.map((r) => r.profit + r.tax)) - damage;
      const paid = factories.map((f, i): Factory => ({
        ...f,
        // Upgrade costs were already taken out of cash when bought.
        cash: f.cash + results[i]!.profit + results[i]!.upgradeSpend,
      }));
      return {
        ...s,
        seed: rng.state,
        factories: paid,
        step: 'report',
        history: [
          ...s.history,
          { round: s.round, taxRate: tax, firms: results, totalPollution, damage, welfare },
        ],
      };
    }

    case 'continue': {
      if (s.step !== 'report') return s;
      const round = s.round + 1;
      if (round >= s.config.rounds) return { ...s, step: 'results' };
      const me = s.factories[0]!;
      const last = s.history[s.history.length - 1];
      return {
        ...s,
        round,
        step: 'decide',
        upgradeThisRound: 0,
        plannedOutput: last?.firms[0]?.output ?? privateOptimum(p, me.tech),
      };
    }
  }
}

// ---------------------------------------------------------------- analysis

export interface FactorySummary {
  readonly playerProfit: number;
  readonly totalProfit: number;
  readonly totalDamage: number;
  readonly totalWelfare: number;
  /** Welfare if every factory had produced its selfish optimum with dirty tech and no tax. */
  readonly marketBenchmark: number;
  /** Welfare if every factory had produced the social optimum with dirty tech. */
  readonly socialBenchmark: number;
  readonly pollutionBeforeTax: number;
  readonly pollutionWithTax: number;
}

export function summarizeFactory(s: FactoryState): FactorySummary {
  const p = s.config.params;
  const n = s.config.firms;
  const rounds = s.history.length;
  const perRound = (q: number) => n * socialValue(p, q, 0);
  const taxStart = s.config.taxFromRound ?? Infinity;
  const avgPollution = (rs: readonly FactoryRound[]) =>
    rs.length ? mean(rs.map((r) => r.totalPollution)) : 0;
  return {
    playerProfit: sum(s.history.map((r) => r.firms[0]!.profit)),
    totalProfit: sum(s.history.map((r) => sum(r.firms.map((f) => f.profit)))),
    totalDamage: sum(s.history.map((r) => r.damage)),
    totalWelfare: sum(s.history.map((r) => r.welfare)),
    marketBenchmark: rounds * perRound(privateOptimum(p, 0)),
    socialBenchmark: rounds * perRound(socialOptimum(p, 0)),
    pollutionBeforeTax: avgPollution(s.history.filter((r) => r.round < taxStart)),
    pollutionWithTax: avgPollution(s.history.filter((r) => r.round >= taxStart)),
  };
}
