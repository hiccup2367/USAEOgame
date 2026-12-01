import { makeCast } from '../core/cast';
import { clamp, mean, proportionalSplit, sum } from '../core/math';
import type { CastOptions } from '../core/cast';
import { createRng, type Rng } from '../core/rng';
import type { Character, ChatLine } from '../core/types';
import {
  DEFAULT_RESOURCE,
  maxSustainableYield,
  nextStock,
  sustainableHarvest,
  type ResourceParams,
} from './resource';

export type Theme = 'fishery' | 'forest';

export const THEMES: Readonly<
  Record<Theme, { label: string; unit: string; units: string; emoji: string; place: string }>
> = {
  fishery: { label: 'Fishery', unit: 'fish', units: 'fish', emoji: '🐟', place: 'Lily Pond' },
  forest: { label: 'Forest', unit: 'log', units: 'logs', emoji: '🪵', place: 'Mossy Woods' },
};

/** How each phase is governed. */
export type Rule = 'open' | 'agreement' | 'quota';

export const RULES: Readonly<Record<Rule, { label: string; blurb: string }>> = {
  open: { label: 'Free for all', blurb: 'No rules. Everyone takes what they want.' },
  agreement: {
    label: 'Handshake deal',
    blurb: 'The group talks and agrees on a limit. Nothing enforces it.',
  },
  quota: { label: 'Official quota', blurb: 'A ranger enforces a strict per-person limit.' },
};

export type Personality = 'steward' | 'greedy' | 'conditional' | 'freeRider';

export const PERSONALITIES: Readonly<Record<Personality, string>> = {
  steward: 'Steward: takes a sustainable share and keeps promises.',
  greedy: 'Maximizer: grabs as much as possible, deals or not.',
  conditional: 'Conditional cooperator: does what the group did last round.',
  freeRider: 'Free rider: agrees to every deal, then quietly takes extra.',
};

export interface CommonsConfig {
  /** The player’s chosen name and mascot. */
  readonly player?: CastOptions;
  readonly seed: number;
  readonly theme: Theme;
  readonly groupSize: number;
  readonly roundsPerPhase: number;
  readonly maxTake: number;
  readonly startStock: number;
  readonly phases: readonly Rule[];
  /** Per-person cap under an official quota. 'auto' = MSY split evenly. */
  readonly quota: number | 'auto';
  /** Refill the resource at the start of each phase so phases compare cleanly. */
  readonly restockEachPhase: boolean;
  readonly resource: ResourceParams;
}

export const DEFAULT_COMMONS_CONFIG: Omit<CommonsConfig, 'seed'> = {
  theme: 'fishery',
  groupSize: 5,
  roundsPerPhase: 3,
  maxTake: 10,
  startStock: 70,
  phases: ['open', 'agreement', 'quota'],
  quota: 'auto',
  restockEachPhase: true,
  resource: DEFAULT_RESOURCE,
};

export interface Harvester extends Character {
  readonly personality: Personality | null;
}

export interface CommonsRound {
  readonly phase: number;
  readonly rule: Rule;
  readonly stockBefore: number;
  readonly requests: readonly number[];
  readonly catches: readonly number[];
  readonly stockAfter: number;
  /** The limit in force (agreed or enforced), if any. */
  readonly limit: number | null;
}

export type CommonsStep = 'intro' | 'talk' | 'decide' | 'outcome' | 'results';

export interface CommonsState {
  readonly config: CommonsConfig;
  readonly seed: number;
  readonly group: readonly Harvester[];
  readonly step: CommonsStep;
  readonly phase: number;
  readonly roundInPhase: number;
  readonly stock: number;
  /** Agreed limit for the current agreement phase, or null if none was reached. */
  readonly agreement: number | null;
  readonly history: readonly CommonsRound[];
  readonly chat: readonly ChatLine[];
}

export type CommonsAction =
  | { type: 'begin' }
  | { type: 'propose'; limit: number }
  | { type: 'skipTalk' }
  | { type: 'harvest'; amount: number }
  | { type: 'continue' };

export const quotaFor = (config: CommonsConfig): number =>
  config.quota === 'auto'
    ? Math.max(1, Math.floor(maxSustainableYield(config.resource) / config.groupSize))
    : config.quota;

export const currentRule = (s: CommonsState): Rule => s.config.phases[s.phase] ?? 'open';

export function activeLimit(s: CommonsState): number | null {
  const rule = currentRule(s);
  if (rule === 'quota') return quotaFor(s.config);
  if (rule === 'agreement') return s.agreement;
  return null;
}

// ---------------------------------------------------------------- setup

export function createCommonsGame(config: CommonsConfig): CommonsState {
  const rng = createRng(config.seed);
  const cast = makeCast(rng, config.groupSize, config.player);
  const kinds: Personality[] = ['steward', 'greedy', 'conditional', 'freeRider'];
  const pool = rng.shuffle(kinds);
  const group = cast.map((c, i): Harvester => ({
    ...c,
    personality: c.isPlayer ? null : pool[(i - 1) % pool.length]!,
  }));
  return {
    config,
    seed: rng.state,
    group,
    step: 'intro',
    phase: 0,
    roundInPhase: 0,
    stock: config.startStock,
    agreement: null,
    history: [],
    chat: [],
  };
}

// ---------------------------------------------------------------- AI

function fairShare(s: CommonsState): number {
  return Math.max(
    0,
    Math.round(sustainableHarvest(s.stock, s.config.resource) / s.config.groupSize),
  );
}

function lastRoundInPhase(s: CommonsState): CommonsRound | undefined {
  const h = s.history[s.history.length - 1];
  return h && h.phase === s.phase ? h : undefined;
}

function aiRequest(s: CommonsState, i: number, rng: Rng): number {
  const me = s.group[i]!;
  const max = s.config.maxTake;
  const share = fairShare(s);
  const rule = currentRule(s);
  const limit = activeLimit(s);
  const last = lastRoundInPhase(s);
  const othersLast = last ? mean(last.catches.filter((_, j) => j !== i)) : null;

  let want: number;
  switch (me.personality) {
    case 'steward':
      want = share + rng.int(0, 1);
      if (limit !== null) want = Math.min(want, limit);
      break;
    case 'greedy':
      want = rng.int(max - 3, max);
      if (rule === 'agreement' && limit !== null && rng.chance(0.4)) want = limit;
      break;
    case 'conditional': {
      const groupKept =
        !last || last.limit === null || last.catches.every((c, j) => j === i || c <= last.limit!);
      if (limit !== null && groupKept) want = limit;
      else want = othersLast !== null ? Math.round(othersLast) : share + 1;
      break;
    }
    case 'freeRider':
      want = limit !== null ? limit + rng.int(2, 4) : rng.int(5, 8);
      break;
    case null:
      want = 0;
  }
  if (rule === 'quota') want = Math.min(want, quotaFor(s.config));
  return clamp(want, 0, max);
}

function aiReaction(
  s: CommonsState,
  h: Harvester,
  limit: number,
): { agree: boolean; line: ChatLine } {
  const unit = THEMES[s.config.theme].units;
  const share = fairShare(s);
  switch (h.personality) {
    case 'steward':
      return limit <= share + 1
        ? {
            agree: true,
            line: {
              from: h.name,
              text: `Yes! ${limit} each keeps the ${unit} coming back.`,
              mood: 'happy',
            },
          }
        : {
            agree: false,
            line: { from: h.name, text: `${limit} is too many. Can we go lower?`, mood: 'worried' },
          };
    case 'greedy':
      return limit >= 5
        ? { agree: true, line: { from: h.name, text: 'Fine, works for me.', mood: 'neutral' } }
        : { agree: false, line: { from: h.name, text: `Only ${limit}? No way.`, mood: 'smug' } };
    case 'conditional':
      return {
        agree: true,
        line: { from: h.name, text: 'I’m in, if everyone else sticks to it.', mood: 'neutral' },
      };
    case 'freeRider':
      return {
        agree: true,
        line: { from: h.name, text: 'Totally! Count me in. 😇', mood: 'smug' },
      };
    case null:
      return { agree: true, line: { from: 'You', text: '' } };
  }
}

// ---------------------------------------------------------------- reducer

export function commonsReducer(s: CommonsState, action: CommonsAction): CommonsState {
  switch (action.type) {
    case 'begin': {
      if (s.step !== 'intro') return s;
      return { ...s, step: currentRule(s) === 'agreement' ? 'talk' : 'decide', chat: [] };
    }

    case 'propose': {
      if (s.step !== 'talk') return s;
      const limit = clamp(Math.round(action.limit), 0, s.config.maxTake);
      const reactions = s.group.filter((h) => !h.isPlayer).map((h) => aiReaction(s, h, limit));
      const yes = 1 + reactions.filter((r) => r.agree).length;
      const passed = yes > s.group.length / 2;
      const chat: ChatLine[] = [
        { from: 'You', text: `Let’s each take at most ${limit}.` },
        ...reactions.map((r) => r.line),
        passed
          ? {
              from: 'Ranger Owl',
              text: `Deal reached: ${limit} each. (${yes} of ${s.group.length} agreed.) Nobody will check, though…`,
              mood: 'neutral',
            }
          : {
              from: 'Ranger Owl',
              text: `No deal. Only ${yes} of ${s.group.length} agreed.`,
              mood: 'sad',
            },
      ];
      return { ...s, step: 'decide', agreement: passed ? limit : null, chat };
    }

    case 'skipTalk':
      if (s.step !== 'talk') return s;
      return {
        ...s,
        step: 'decide',
        agreement: null,
        chat: [{ from: 'Ranger Owl', text: 'No deal this time.', mood: 'neutral' }],
      };

    case 'harvest': {
      if (s.step !== 'decide') return s;
      const rng = createRng(s.seed);
      const rule = currentRule(s);
      let mine = clamp(Math.round(action.amount), 0, s.config.maxTake);
      if (rule === 'quota') mine = Math.min(mine, quotaFor(s.config));
      const requests = s.group.map((h, i) => (h.isPlayer ? mine : aiRequest(s, i, rng)));
      const catches = proportionalSplit(s.stock, requests);
      const stockAfter = nextStock(s.stock, sum(catches), s.config.resource);
      const round: CommonsRound = {
        phase: s.phase,
        rule,
        stockBefore: s.stock,
        requests,
        catches,
        stockAfter,
        limit: activeLimit(s),
      };
      return {
        ...s,
        seed: rng.state,
        step: 'outcome',
        stock: stockAfter,
        history: [...s.history, round],
      };
    }

    case 'continue': {
      if (s.step !== 'outcome') return s;
      if (s.roundInPhase + 1 < s.config.roundsPerPhase) {
        return { ...s, step: 'decide', roundInPhase: s.roundInPhase + 1 };
      }
      const phase = s.phase + 1;
      if (phase >= s.config.phases.length) return { ...s, step: 'results' };
      return {
        ...s,
        step: 'intro',
        phase,
        roundInPhase: 0,
        agreement: null,
        chat: [],
        stock: s.config.restockEachPhase ? s.config.startStock : s.stock,
      };
    }
  }
}

// ---------------------------------------------------------------- analysis

export interface PhaseSummary {
  readonly phase: number;
  readonly rule: Rule;
  readonly rounds: readonly CommonsRound[];
  readonly groupCatch: number;
  readonly playerCatch: number;
  readonly startStock: number;
  readonly endStock: number;
  /** Ids of characters who took more than the limit in force at least once. */
  readonly limitBreakers: readonly string[];
  /** Group catch plus the stock left behind, valued one point per unit. */
  readonly groupWelfare: number;
}

export function summarizeCommons(s: CommonsState): PhaseSummary[] {
  return s.config.phases.flatMap((rule, phase) => {
    const rounds = s.history.filter((r) => r.phase === phase);
    if (rounds.length === 0) return [];
    const groupCatch = sum(rounds.map((r) => sum(r.catches)));
    const endStock = rounds[rounds.length - 1]!.stockAfter;
    const breakers = s.group
      .filter((_, i) => rounds.some((r) => r.limit !== null && r.catches[i]! > r.limit))
      .map((h) => h.id);
    return [
      {
        phase,
        rule,
        rounds,
        groupCatch,
        playerCatch: sum(rounds.map((r) => r.catches[0]!)),
        startStock: rounds[0]!.stockBefore,
        endStock,
        limitBreakers: breakers,
        groupWelfare: groupCatch + endStock,
      },
    ];
  });
}
