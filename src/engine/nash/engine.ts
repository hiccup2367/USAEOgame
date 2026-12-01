import { makeCast } from '../core/cast';
import type { CastOptions } from '../core/cast';
import { createRng, type Rng } from '../core/rng';
import type { Character, ChatLine } from '../core/types';
import {
  dominance,
  payoffAt,
  pureNashEquilibria,
  socialOptima,
  type Cell,
  type Payoff,
} from './payoffs';
import { findScenario, type Scenario } from './scenarios';

export type Personality = 'tit-for-tat' | 'grim' | 'generous' | 'pavlov' | 'sneaky';

export const PERSONALITIES: Readonly<Record<Personality, { label: string; blurb: string }>> = {
  'tit-for-tat': {
    label: 'Tit-for-tat',
    blurb: 'Starts nice, then copies whatever you did last round.',
  },
  grim: {
    label: 'Grim trigger',
    blurb: 'Cooperates until you betray them once, then never forgives.',
  },
  generous: {
    label: 'Generous tit-for-tat',
    blurb: 'Like tit-for-tat, but forgives a betrayal about a third of the time.',
  },
  pavlov: {
    label: 'Win-stay, lose-shift',
    blurb: 'Repeats a move that worked out and switches after a bad round.',
  },
  sneaky: {
    label: 'Sneaky',
    blurb: 'Builds trust early, then exploits your promises and betrays at the very end.',
  },
};

export interface NashConfig {
  /** The player’s chosen name and mascot. */
  readonly player?: CastOptions;
  readonly seed: number;
  readonly scenarioId: string;
  readonly rounds: number;
  /** Omit to draw a hidden personality at random. */
  readonly personality?: Personality;
}

export const DEFAULT_NASH_CONFIG: Omit<NashConfig, 'seed'> = { scenarioId: 'price-war', rounds: 8 };

export interface NashRound {
  readonly player: number;
  readonly opponent: number;
  readonly payoff: Payoff;
  /** What each side said they would do before this round, if anything. */
  readonly playerPromise: number | null;
  readonly opponentPromise: number | null;
}

export type NashPhase = 'choose' | 'reveal' | 'talk' | 'results';

export type PlayerMessage = 'promise' | 'warn' | 'apologize' | 'silent';

export interface NashState {
  readonly config: NashConfig;
  readonly seed: number;
  readonly scenario: Scenario;
  readonly opponent: Character & { readonly personality: Personality };
  readonly phase: NashPhase;
  readonly round: number;
  readonly history: readonly NashRound[];
  readonly chat: readonly ChatLine[];
  readonly playerPromise: number | null;
  readonly opponentPromise: number | null;
}

export type NashAction =
  | { type: 'choose'; action: number }
  | { type: 'continue' }
  | { type: 'say'; message: PlayerMessage }
  | { type: 'next' };

export function createNashGame(config: NashConfig): NashState {
  const rng = createRng(config.seed);
  const [, rival] = makeCast(rng, 2, config.player);
  const personality = config.personality ?? rng.pick(Object.keys(PERSONALITIES) as Personality[]);
  return {
    config,
    seed: rng.state,
    scenario: findScenario(config.scenarioId),
    opponent: { ...rival!, personality },
    phase: 'choose',
    round: 0,
    history: [],
    chat: [
      { from: rival!.name, text: 'Ready when you are. May the best strategy win!', mood: 'happy' },
    ],
    playerPromise: null,
    opponentPromise: null,
  };
}

// ---------------------------------------------------------------- opponent brain

function opponentMove(state: NashState, rng: Rng): number {
  const { cooperate: C, defect: D } = state.scenario;
  const h = state.history;
  const last = h[h.length - 1];
  const isLastRound = state.round === state.config.rounds - 1;

  switch (state.opponent.personality) {
    case 'tit-for-tat':
      return last ? last.player : C;
    case 'grim':
      return h.some((r) => r.player === D) ? D : C;
    case 'generous':
      if (!last || last.player === C) return C;
      return rng.chance(0.35) ? C : D;
    case 'pavlov': {
      if (!last) return C;
      const R = payoffAt(state.scenario, C, C)[1];
      const P = payoffAt(state.scenario, D, D)[1];
      const won = last.payoff[1] >= (R + P) / 2;
      return won ? last.opponent : last.opponent === C ? D : C;
    }
    case 'sneaky':
      if (state.round < 2) return C;
      if (isLastRound || state.playerPromise === C) return D;
      return last ? last.player : C;
  }
}

function opponentReply(
  state: NashState,
  message: PlayerMessage,
): { text: string; promise: number | null; mood: ChatLine['mood'] } {
  const { cooperate: C, defect: D, actions } = state.scenario;
  const coopName = actions[1][C]!.toLowerCase();
  const last = state.history[state.history.length - 1];
  const betrayedMe = last?.player === D && last.opponent === C;

  switch (state.opponent.personality) {
    case 'grim':
      if (state.history.some((r) => r.player === D))
        return { text: 'You burned me once. I am done trusting you.', promise: D, mood: 'sad' };
      return { text: `I’ll ${coopName} as long as you do.`, promise: C, mood: 'happy' };
    case 'sneaky':
      return {
        text:
          message === 'promise'
            ? `Of course! I’ll ${coopName} too. 😇`
            : `Let’s both ${coopName}, friend.`,
        promise: C,
        mood: 'smug',
      };
    case 'tit-for-tat':
    case 'generous':
      if (message === 'apologize' && betrayedMe)
        return {
          text: 'Apology noted. Show me with your next move.',
          promise: null,
          mood: 'neutral',
        };
      if (message === 'warn')
        return { text: 'If you go that way, so will I.', promise: D, mood: 'worried' };
      return { text: 'I treat you how you treat me.', promise: null, mood: 'neutral' };
    case 'pavlov':
      if (message === 'promise')
        return { text: `Sounds good, I’ll ${coopName}.`, promise: C, mood: 'happy' };
      return { text: 'I’ll stick with what’s working.', promise: null, mood: 'neutral' };
  }
}

// ---------------------------------------------------------------- reducer

export function nashReducer(state: NashState, action: NashAction): NashState {
  switch (action.type) {
    case 'choose': {
      if (state.phase !== 'choose') return state;
      if (action.action < 0 || action.action >= state.scenario.actions[0].length) return state;
      const rng = createRng(state.seed);
      const opp = opponentMove(state, rng);
      const payoff = payoffAt(state.scenario, action.action, opp);
      const round: NashRound = {
        player: action.action,
        opponent: opp,
        payoff,
        playerPromise: state.playerPromise,
        opponentPromise: state.opponentPromise,
      };
      return { ...state, seed: rng.state, phase: 'reveal', history: [...state.history, round] };
    }

    case 'continue': {
      if (state.phase !== 'reveal') return state;
      const round = state.round + 1;
      if (round >= state.config.rounds) return { ...state, round, phase: 'results' };
      return { ...state, round, phase: 'talk', playerPromise: null, opponentPromise: null };
    }

    case 'say': {
      if (state.phase !== 'talk') return state;
      const { cooperate: C, defect: D, actions } = state.scenario;
      const lines: Record<PlayerMessage, string> = {
        promise: `Let’s both ${actions[0][C]!.toLowerCase()} this time.`,
        warn: `Heads up: I’m going to ${actions[0][D]!.toLowerCase()}.`,
        apologize: 'Sorry about last round. Truce?',
        silent: '…',
      };
      const playerPromise = action.message === 'promise' ? C : action.message === 'warn' ? D : null;
      const reply =
        action.message === 'silent'
          ? { text: 'The silent type, huh?', promise: null, mood: 'neutral' as const }
          : opponentReply(state, action.message);
      return {
        ...state,
        playerPromise,
        opponentPromise: reply.promise,
        chat: [
          ...state.chat,
          { from: 'You', text: lines[action.message] },
          { from: state.opponent.name, text: reply.text, mood: reply.mood ?? 'neutral' },
        ],
      };
    }

    case 'next':
      if (state.phase !== 'talk') return state;
      return { ...state, phase: 'choose' };
  }
}

// ---------------------------------------------------------------- analysis

export interface NashSummary {
  readonly playerTotal: number;
  readonly opponentTotal: number;
  readonly equilibria: readonly Cell[];
  readonly optimum: { readonly cells: readonly Cell[]; readonly total: number };
  /** Combined score if every round had landed on the social optimum. */
  readonly bestPossibleTotal: number;
  /** Combined score if every round had landed on the first equilibrium. */
  readonly equilibriumTotal: number;
  readonly playerCooperationRate: number;
  readonly opponentCooperationRate: number;
  readonly opponentPromisesKept: { readonly kept: number; readonly made: number };
  readonly playerPromisesKept: { readonly kept: number; readonly made: number };
  readonly dominant: readonly ('strict' | 'weak' | null)[];
}

export function summarizeNash(state: NashState): NashSummary {
  const g = state.scenario;
  const h = state.history;
  const eq = pureNashEquilibria(g);
  const opt = socialOptima(g);
  const firstEq = eq[0];
  const kept = (who: 'player' | 'opponent') => {
    const made = h.filter((r) => (who === 'player' ? r.playerPromise : r.opponentPromise) !== null);
    return {
      made: made.length,
      kept: made.filter((r) =>
        who === 'player' ? r.player === r.playerPromise : r.opponent === r.opponentPromise,
      ).length,
    };
  };
  const rate = (pick: (r: NashRound) => number) =>
    h.length === 0 ? 0 : h.filter((r) => pick(r) === g.cooperate).length / h.length;
  return {
    playerTotal: h.reduce((s, r) => s + r.payoff[0], 0),
    opponentTotal: h.reduce((s, r) => s + r.payoff[1], 0),
    equilibria: eq,
    optimum: opt,
    bestPossibleTotal: opt.total * h.length,
    equilibriumTotal: firstEq
      ? (payoffAt(g, ...firstEq)[0] + payoffAt(g, ...firstEq)[1]) * h.length
      : 0,
    playerCooperationRate: rate((r) => r.player),
    opponentCooperationRate: rate((r) => r.opponent),
    opponentPromisesKept: kept('opponent'),
    playerPromisesKept: kept('player'),
    dominant: g.actions[0].map((_, a) => dominance(g, 0, a)),
  };
}
