import { makeCast } from '../core/cast';
import { mean } from '../core/math';
import type { CastOptions } from '../core/cast';
import { createRng, type Rng } from '../core/rng';
import type { Character } from '../core/types';
import { equilibrium, type Equilibrium } from './curves';

export type Side = 'buyer' | 'seller';

export type Shock = 'none' | 'demand-up' | 'demand-down' | 'cost-up' | 'cost-down';

export const SHOCKS: Readonly<Record<Shock, { label: string; headline: string }>> = {
  none: { label: 'No shock', headline: 'Business as usual at the night market.' },
  'demand-up': {
    label: 'Demand rises',
    headline: 'A mochi video went viral! Every buyer now values a box more.',
  },
  'demand-down': {
    label: 'Demand falls',
    headline: 'A rival dessert craze hits town. Buyers value mochi less.',
  },
  'cost-up': {
    label: 'Costs rise',
    headline: 'Rice flour prices jumped. Every seller’s cost per box went up.',
  },
  'cost-down': {
    label: 'Costs fall',
    headline: 'A new rice mill opened. Every seller’s cost per box went down.',
  },
};

export interface MarketConfig {
  /** The player’s chosen name and mascot. */
  readonly player?: CastOptions;
  readonly seed: number;
  readonly tradersPerSide: number;
  readonly periods: number;
  readonly ticksPerPeriod: number;
  readonly shock: Shock;
  /** Zero-based period where the shock starts (and stays). */
  readonly shockPeriod: number;
  readonly shockSize: number;
  readonly playerSide: Side;
}

export const DEFAULT_MARKET_CONFIG: Omit<MarketConfig, 'seed' | 'playerSide'> = {
  tradersPerSide: 8,
  periods: 4,
  ticksPerPeriod: 48,
  shock: 'demand-up',
  shockPeriod: 2,
  shockSize: 18,
};

export interface Trader extends Character {
  readonly side: Side;
  /** Base value (buyer) or cost (seller), before any shock. */
  readonly baseLimit: number;
}

export interface Quote {
  readonly traderId: string;
  readonly price: number;
}

export interface Transaction {
  readonly period: number;
  readonly tick: number;
  readonly price: number;
  readonly buyerId: string;
  readonly sellerId: string;
  /** Buyer value minus seller cost: the gains this trade created. */
  readonly surplus: number;
}

export type MarketEvent =
  | {
      readonly kind: 'bid' | 'ask';
      readonly traderId: string;
      readonly price: number;
      readonly tick: number;
    }
  | { readonly kind: 'trade'; readonly tx: Transaction };

export type MarketPhase = 'briefing' | 'trading' | 'review' | 'results';

export interface MarketState {
  readonly config: MarketConfig;
  readonly seed: number;
  readonly traders: readonly Trader[];
  readonly playerId: string;
  readonly phase: MarketPhase;
  readonly period: number;
  readonly tick: number;
  readonly bestBid: Quote | null;
  readonly bestAsk: Quote | null;
  /** Traders who have already traded their one unit this period. */
  readonly done: readonly string[];
  readonly transactions: readonly Transaction[];
  readonly feed: readonly MarketEvent[];
  /** Feedback for the player’s last rejected action. */
  readonly notice: string | null;
}

export type MarketAction =
  | { type: 'open' }
  | { type: 'tick' }
  | { type: 'quote'; price: number }
  | { type: 'acceptBest' }
  | { type: 'fastForward' }
  | { type: 'continue' };

const FEED_LENGTH = 10;

// ---------------------------------------------------------------- setup

export function createMarketGame(config: MarketConfig): MarketState {
  const rng = createRng(config.seed);
  const n = config.tradersPerSide;
  const cast = makeCast(rng, n * 2, config.player);
  const step = 60 / Math.max(1, n - 1);
  const values = rng.shuffle(
    Array.from({ length: n }, (_, i) => Math.round(100 - i * step + rng.int(-3, 3))),
  );
  const costs = rng.shuffle(
    Array.from({ length: n }, (_, i) => Math.round(20 + i * step + rng.int(-3, 3))),
  );

  // Put the player on their chosen side with a limit that gives them a real
  // chance to trade (an intra-marginal trader), so the round is never a dud.
  const sideLimits = config.playerSide === 'buyer' ? values : costs;
  const sorted = sideLimits
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (config.playerSide === 'buyer' ? b.v - a.v : a.v - b.v));
  const playerSlot = sorted[rng.int(1, Math.max(1, Math.floor(n / 2) - 1))]!.i;
  const playerIndex = config.playerSide === 'buyer' ? playerSlot : n + playerSlot;

  const order = [playerIndex, ...cast.map((_, i) => i).filter((i) => i !== playerIndex)];
  const traders: Trader[] = order.map((slot, k) => {
    const who = cast[k]!;
    const side: Side = slot < n ? 'buyer' : 'seller';
    return { ...who, side, baseLimit: side === 'buyer' ? values[slot]! : costs[slot - n]! };
  });

  return {
    config,
    seed: rng.state,
    traders,
    playerId: traders[0]!.id,
    phase: 'briefing',
    period: 0,
    tick: 0,
    bestBid: null,
    bestAsk: null,
    done: [],
    transactions: [],
    feed: [],
    notice: null,
  };
}

// ---------------------------------------------------------------- queries

export function limitOf(state: Pick<MarketState, 'config'>, t: Trader, period: number): number {
  const { shock, shockPeriod, shockSize } = state.config;
  if (shock === 'none' || period < shockPeriod) return t.baseLimit;
  if (t.side === 'buyer') {
    if (shock === 'demand-up') return t.baseLimit + shockSize;
    if (shock === 'demand-down') return Math.max(1, t.baseLimit - shockSize);
  } else {
    if (shock === 'cost-up') return t.baseLimit + shockSize;
    if (shock === 'cost-down') return Math.max(1, t.baseLimit - shockSize);
  }
  return t.baseLimit;
}

export function limitsFor(
  state: MarketState,
  period: number,
): { values: number[]; costs: number[] } {
  const values: number[] = [];
  const costs: number[] = [];
  for (const t of state.traders)
    (t.side === 'buyer' ? values : costs).push(limitOf(state, t, period));
  return { values, costs };
}

export const equilibriumFor = (state: MarketState, period: number): Equilibrium => {
  const { values, costs } = limitsFor(state, period);
  return equilibrium(values, costs);
};

export const traderById = (state: MarketState, id: string): Trader =>
  state.traders.find((t) => t.id === id)!;

export const player = (state: MarketState): Trader => traderById(state, state.playerId);

export const periodTransactions = (state: MarketState, period: number): Transaction[] =>
  state.transactions.filter((t) => t.period === period);

/** True when no remaining buyer values a unit at or above any remaining seller’s cost. */
function noGainsLeft(state: MarketState): boolean {
  const open = state.traders.filter((t) => !state.done.includes(t.id));
  const bestValue = Math.max(
    -Infinity,
    ...open.filter((t) => t.side === 'buyer').map((t) => limitOf(state, t, state.period)),
  );
  const lowestCost = Math.min(
    Infinity,
    ...open.filter((t) => t.side === 'seller').map((t) => limitOf(state, t, state.period)),
  );
  return bestValue < lowestCost;
}

// ---------------------------------------------------------------- mechanics

function pushFeed(feed: readonly MarketEvent[], e: MarketEvent): MarketEvent[] {
  return [e, ...feed].slice(0, FEED_LENGTH);
}

function execute(
  state: MarketState,
  buyerId: string,
  sellerId: string,
  price: number,
): MarketState {
  const b = traderById(state, buyerId);
  const s = traderById(state, sellerId);
  const tx: Transaction = {
    period: state.period,
    tick: state.tick,
    price,
    buyerId,
    sellerId,
    surplus: limitOf(state, b, state.period) - limitOf(state, s, state.period),
  };
  return {
    ...state,
    bestBid: null,
    bestAsk: null,
    done: [...state.done, buyerId, sellerId],
    transactions: [...state.transactions, tx],
    feed: pushFeed(state.feed, { kind: 'trade', tx }),
  };
}

/** Submit a bid or ask for trader `t` at `price`. Crossing quotes trade at the standing price. */
function submit(state: MarketState, t: Trader, price: number): MarketState {
  if (t.side === 'buyer') {
    if (state.bestAsk && price >= state.bestAsk.price)
      return execute(state, t.id, state.bestAsk.traderId, state.bestAsk.price);
    if (state.bestBid && price <= state.bestBid.price) return state;
    return {
      ...state,
      bestBid: { traderId: t.id, price },
      feed: pushFeed(state.feed, { kind: 'bid', traderId: t.id, price, tick: state.tick }),
    };
  }
  if (state.bestBid && price <= state.bestBid.price)
    return execute(state, state.bestBid.traderId, t.id, state.bestBid.price);
  if (state.bestAsk && price >= state.bestAsk.price) return state;
  return {
    ...state,
    bestAsk: { traderId: t.id, price },
    feed: pushFeed(state.feed, { kind: 'ask', traderId: t.id, price, tick: state.tick }),
  };
}

/**
 * Zero-intelligence-constrained traders (Gode & Sunder, 1993) with a light
 * learning anchor: after the first period they quote around last period’s
 * average price. They never trade at a loss.
 */
function aiQuote(state: MarketState, t: Trader, rng: Rng): number {
  const limit = limitOf(state, t, state.period);
  const prev = periodTransactions(state, state.period - 1);
  const anchor = prev.length > 0 ? mean(prev.map((x) => x.price)) : null;
  if (t.side === 'buyer') {
    const ask = state.bestAsk?.price;
    if (ask !== undefined && ask <= limit && rng.chance(0.3)) return ask;
    const lo = anchor !== null ? Math.min(limit, anchor * 0.82) : limit * 0.45;
    return Math.round(rng.float(Math.max(1, lo), limit));
  }
  const bid = state.bestBid?.price;
  if (bid !== undefined && bid >= limit && rng.chance(0.3)) return bid;
  const hi = anchor !== null ? Math.max(limit, anchor * 1.18) : Math.max(limit * 1.7, limit + 25);
  return Math.round(rng.float(limit, hi));
}

function endPeriodIfDone(state: MarketState): MarketState {
  if (state.tick >= state.config.ticksPerPeriod || noGainsLeft(state)) {
    return { ...state, phase: 'review', bestBid: null, bestAsk: null };
  }
  return state;
}

function step(state: MarketState, rng: Rng): MarketState {
  const active = state.traders.filter((t) => !t.isPlayer && !state.done.includes(t.id));
  let next: MarketState = { ...state, tick: state.tick + 1 };
  if (active.length > 0) {
    const t = rng.pick(active);
    next = submit(next, t, aiQuote(next, t, rng));
  }
  return endPeriodIfDone(next);
}

// ---------------------------------------------------------------- reducer

export function marketReducer(state: MarketState, action: MarketAction): MarketState {
  switch (action.type) {
    case 'open':
      if (state.phase !== 'briefing') return state;
      return {
        ...state,
        phase: 'trading',
        tick: 0,
        done: [],
        bestBid: null,
        bestAsk: null,
        feed: [],
        notice: null,
      };

    case 'tick': {
      if (state.phase !== 'trading') return state;
      const rng = createRng(state.seed);
      const next = step(state, rng);
      return { ...next, seed: rng.state };
    }

    case 'fastForward': {
      if (state.phase !== 'trading') return state;
      const rng = createRng(state.seed);
      let next = state;
      while (next.phase === 'trading') next = step(next, rng);
      return { ...next, seed: rng.state };
    }

    case 'quote': {
      if (state.phase !== 'trading') return state;
      const me = player(state);
      if (state.done.includes(me.id))
        return { ...state, notice: 'You already traded this period.' };
      const price = Math.round(action.price);
      const limit = limitOf(state, me, state.period);
      if (!Number.isFinite(price) || price <= 0)
        return { ...state, notice: 'Enter a price above zero.' };
      if (me.side === 'buyer' && price > limit)
        return {
          ...state,
          notice: `Bidding ${price} would lose you money. Your value is ${limit}.`,
        };
      if (me.side === 'seller' && price < limit)
        return { ...state, notice: `Asking ${price} would lose you money. Your cost is ${limit}.` };
      const book = me.side === 'buyer' ? state.bestBid : state.bestAsk;
      const crosses =
        me.side === 'buyer'
          ? state.bestAsk && price >= state.bestAsk.price
          : state.bestBid && price <= state.bestBid.price;
      if (!crosses && book && (me.side === 'buyer' ? price <= book.price : price >= book.price)) {
        return {
          ...state,
          notice: `Beat the current best ${me.side === 'buyer' ? 'bid' : 'ask'} of ${book.price} to post a quote.`,
        };
      }
      return endPeriodIfDone({ ...submit(state, me, price), notice: null });
    }

    case 'acceptBest': {
      if (state.phase !== 'trading') return state;
      const me = player(state);
      if (state.done.includes(me.id))
        return { ...state, notice: 'You already traded this period.' };
      const limit = limitOf(state, me, state.period);
      const standing = me.side === 'buyer' ? state.bestAsk : state.bestBid;
      if (!standing)
        return {
          ...state,
          notice: `There is no ${me.side === 'buyer' ? 'ask' : 'bid'} to accept yet.`,
        };
      if (me.side === 'buyer' ? standing.price > limit : standing.price < limit)
        return { ...state, notice: `Accepting ${standing.price} would lose you money.` };
      const next =
        me.side === 'buyer'
          ? execute(state, me.id, standing.traderId, standing.price)
          : execute(state, standing.traderId, me.id, standing.price);
      return endPeriodIfDone({ ...next, notice: null });
    }

    case 'continue': {
      if (state.phase !== 'review') return state;
      const period = state.period + 1;
      if (period >= state.config.periods) return { ...state, phase: 'results' };
      return { ...state, period, tick: 0, phase: 'briefing', done: [], feed: [], notice: null };
    }
  }
}

// ---------------------------------------------------------------- analysis

export interface PeriodSummary {
  readonly period: number;
  readonly equilibrium: Equilibrium;
  readonly trades: number;
  readonly averagePrice: number | null;
  readonly surplus: number;
  /** Realized gains from trade as a share of the maximum possible. */
  readonly efficiency: number;
  readonly playerProfit: number;
  readonly shocked: boolean;
}

export function playerProfit(state: MarketState, tx: Transaction): number {
  const me = player(state);
  const limit = limitOf(state, me, tx.period);
  if (tx.buyerId === me.id) return limit - tx.price;
  if (tx.sellerId === me.id) return tx.price - limit;
  return 0;
}

export function summarizePeriod(state: MarketState, period: number): PeriodSummary {
  const txs = periodTransactions(state, period);
  const eq = equilibriumFor(state, period);
  const surplus = txs.reduce((s, t) => s + t.surplus, 0);
  return {
    period,
    equilibrium: eq,
    trades: txs.length,
    averagePrice: txs.length ? mean(txs.map((t) => t.price)) : null,
    surplus,
    efficiency: eq.maxSurplus > 0 ? surplus / eq.maxSurplus : 0,
    playerProfit: txs.reduce((s, t) => s + playerProfit(state, t), 0),
    shocked: state.config.shock !== 'none' && period >= state.config.shockPeriod,
  };
}

export function summarizeMarket(state: MarketState): PeriodSummary[] {
  const last = state.phase === 'results' ? state.config.periods : state.period + 1;
  return Array.from({ length: last }, (_, p) => summarizePeriod(state, p));
}
