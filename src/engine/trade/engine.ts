import type { CastOptions } from '../core/cast';
import { createRng, type Rng } from '../core/rng';
import type { ChatLine, Species } from '../core/types';
import {
  absoluteAdvantage,
  autarkyAllocation,
  comparativeAdvantage,
  isBeyondPpf,
  opportunityCost,
  other,
  produce,
  wellbeing,
  type Bundle,
  type GoodIndex,
  type Pair,
  type Producer,
} from './production';

// ---------------------------------------------------------------- data

export interface Good {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
}

export const GOODS: readonly Good[] = [
  { id: 'apples', name: 'Apples', emoji: '🍎' },
  { id: 'oranges', name: 'Oranges', emoji: '🍊' },
  { id: 'bread', name: 'Bread', emoji: '🍞' },
  { id: 'cheese', name: 'Cheese', emoji: '🧀' },
  { id: 'scarves', name: 'Scarves', emoji: '🧣' },
  { id: 'honey', name: 'Honey', emoji: '🍯' },
  { id: 'rice', name: 'Rice', emoji: '🍚' },
  { id: 'teddies', name: 'Teddy bears', emoji: '🧸' },
];

const COUNTRY_DEFS: readonly { name: string; species: Species; flag: string }[] = [
  { name: 'Bunnyvale', species: 'bunny', flag: '🌸' },
  { name: 'Purrland', species: 'cat', flag: '🐾' },
  { name: 'Cubbington', species: 'bear', flag: '🍯' },
  { name: 'Ribbitopia', species: 'frog', flag: '🪷' },
];

export interface Country extends Producer {
  readonly id: number;
  readonly name: string;
  readonly species: Species;
  readonly flag: string;
  readonly isPlayer: boolean;
  /** How hard this country bargains: the share of surplus it keeps for itself. */
  readonly margin: number;
}

export interface TradeConfig {
  /** The player’s chosen name and mascot. */
  readonly player?: CastOptions;
  readonly seed: number;
  /** Workers per country. */
  readonly workers: number;
  /** Fix the two goods; omit to draw them at random. */
  readonly goods?: Pair<string>;
  /** Proposals the player may make to one partner before talks stall. */
  readonly maxProposals: number;
}

export const DEFAULT_TRADE_CONFIG: Omit<TradeConfig, 'seed'> = { workers: 10, maxProposals: 4 };

export const TRADE_ROUNDS = 3;

/**
 * A swap. `giver` hands over `give` units of `good`; `receiver` hands back
 * `get` units of the other good.
 */
export interface TradeOffer {
  readonly giver: number;
  readonly receiver: number;
  readonly good: GoodIndex;
  readonly give: number;
  readonly get: number;
}

export interface TradeRecord extends TradeOffer {
  readonly round: number;
  readonly involvesPlayer: boolean;
}

export type NegotiationStatus = 'open' | 'deal' | 'stalled';

export interface Negotiation {
  readonly partner: number;
  readonly proposals: number;
  readonly status: NegotiationStatus;
  /** Standing offer from the partner that the player can accept. */
  readonly counter: TradeOffer | null;
  readonly chat: readonly ChatLine[];
}

export type TradePhase = 'produce' | 'trade' | 'results';

export interface TradeState {
  readonly config: TradeConfig;
  readonly seed: number;
  readonly goods: Pair<Good>;
  readonly countries: readonly Country[];
  /** Workers each country puts on good 0. */
  readonly allocation: readonly number[];
  readonly produced: readonly Bundle[];
  readonly inventory: readonly Bundle[];
  readonly phase: TradePhase;
  readonly round: number;
  /** Per round: the player’s partner, then the two AI countries paired together. */
  readonly schedule: readonly { partner: number; aiPair: Pair<number> }[];
  readonly negotiation: Negotiation | null;
  readonly trades: readonly TradeRecord[];
}

export type TradeAction =
  | { type: 'allocate'; onFirst: number }
  | { type: 'produce' }
  | { type: 'propose'; good: GoodIndex; give: number; get: number }
  | { type: 'acceptCounter' }
  | { type: 'finishRound' };

export const PLAYER = 0;

// ---------------------------------------------------------------- setup

function countryDefs(player?: CastOptions): { name: string; species: Species; flag: string }[] {
  const mine = player?.playerSpecies;
  if (!mine || mine === COUNTRY_DEFS[0]!.species) return COUNTRY_DEFS.slice();
  // Swap so the player’s mascot leads country 0 and nobody is duplicated.
  return COUNTRY_DEFS.map((d, i) => {
    if (i === 0) return { ...d, species: mine };
    if (d.species === mine) return { ...d, species: COUNTRY_DEFS[0]!.species };
    return d;
  });
}

function drawCountries(rng: Rng, workers: number, player?: CastOptions): Country[] {
  const defs = countryDefs(player);
  let fallback: Country[] | null = null;
  for (let attempt = 0; attempt < 500; attempt++) {
    const countries = defs.map((def, id): Country => ({
      id,
      ...def,
      isPlayer: id === PLAYER,
      workers,
      productivity: [rng.int(1, 6), rng.int(1, 6)],
      margin: id === PLAYER ? 0 : rng.float(0.08, 0.22),
    }));
    const costs = countries.map((c) => opportunityCost(c, 0));
    const distinct = new Set(costs.map((c) => c.toFixed(6))).size === costs.length;
    if (!distinct) continue;
    fallback ??= countries;
    // The lesson lands best when one country is better at everything yet
    // still gains by specializing, so prefer draws where that happens.
    const bothAbs = countries.some(
      (_, i) =>
        absoluteAdvantage(countries, 0).includes(i) && absoluteAdvantage(countries, 1).includes(i),
    );
    if (bothAbs) return countries;
  }
  return (
    fallback ??
    defs.map((def, id) => ({
      id,
      ...def,
      isPlayer: id === PLAYER,
      workers,
      productivity: [id + 1, 4 - id] as const,
      margin: 0.15,
    }))
  );
}

function drawGoods(rng: Rng, fixed?: Pair<string>): Pair<Good> {
  if (fixed) {
    const find = (id: string) => GOODS.find((g) => g.id === id) ?? GOODS[0]!;
    return [find(fixed[0]), find(fixed[1])];
  }
  const [a, b] = rng.shuffle(GOODS);
  return [a!, b!];
}

/** AI countries specialize toward their comparative advantage, imperfectly. */
function aiAllocation(rng: Rng, countries: readonly Country[], i: number): number {
  const c = countries[i]!;
  const myCost = opportunityCost(c, 0);
  const cheaper = countries.filter((o) => opportunityCost(o, 0) < myCost).length;
  const specializeInFirst = cheaper < countries.length / 2;
  const slack = rng.chance(0.65) ? 0 : rng.int(1, 2);
  return specializeInFirst ? c.workers - slack : slack;
}

export function createTradeGame(config: TradeConfig): TradeState {
  const rng = createRng(config.seed);
  const goods = drawGoods(rng, config.goods);
  const countries = drawCountries(rng, config.workers, config.player);
  const others = rng.shuffle([1, 2, 3]);
  const schedule = others.map((partner) => {
    const rest = [1, 2, 3].filter((x) => x !== partner);
    return { partner, aiPair: [rest[0]!, rest[1]!] as const };
  });
  return {
    config,
    seed: rng.state,
    goods,
    countries,
    allocation: countries.map((c) => Math.round(c.workers / 2)),
    produced: countries.map(() => [0, 0] as const),
    inventory: countries.map(() => [0, 0] as const),
    phase: 'produce',
    round: 0,
    schedule,
    negotiation: null,
    trades: [],
  };
}

// ---------------------------------------------------------------- trading helpers

/** Largest payment (in the other good) country `c` will make for `qty` of `good`. */
export function maxPayment(c: Country, good: GoodIndex, qty: number): number {
  return Math.floor(qty * opportunityCost(c, good) * (1 - c.margin) + 1e-9);
}

/** Smallest payment country `c` will take for selling `qty` of `good`. */
export function minPayment(c: Country, good: GoodIndex, qty: number): number {
  return Math.ceil(qty * opportunityCost(c, good) * (1 + c.margin) - 1e-9);
}

export function canAfford(inventory: readonly Bundle[], offer: TradeOffer): boolean {
  return (
    offer.give > 0 &&
    offer.get > 0 &&
    inventory[offer.giver]![offer.good] >= offer.give &&
    inventory[offer.receiver]![other(offer.good)] >= offer.get
  );
}

export function applyTrade(inventory: readonly Bundle[], offer: TradeOffer): Bundle[] {
  const g = offer.good;
  const h = other(g);
  return inventory.map((b, i): Bundle => {
    const next: [number, number] = [b[0], b[1]];
    if (i === offer.giver) {
      next[g] -= offer.give;
      next[h] += offer.get;
    } else if (i === offer.receiver) {
      next[g] += offer.give;
      next[h] -= offer.get;
    }
    return next;
  });
}

function openingOffer(
  state: TradeState,
  partner: number,
  inventory: readonly Bundle[],
): TradeOffer | null {
  const c = state.countries[partner]!;
  const good: GoodIndex = inventory[partner]![0] >= inventory[partner]![1] ? 0 : 1;
  // Size the offer so the player can actually pay for it.
  const unitPrice = opportunityCost(c, good) * (1 + c.margin);
  const affordable = Math.floor(inventory[PLAYER]![other(good)] / unitPrice);
  const give = Math.max(1, Math.min(Math.floor(inventory[partner]![good] * 0.3), affordable));
  const get = Math.max(1, minPayment(c, good, give));
  const offer: TradeOffer = { giver: partner, receiver: PLAYER, good, give, get };
  return canAfford(inventory, offer) ? offer : null;
}

function startNegotiation(
  state: TradeState,
  round: number,
  inventory: readonly Bundle[],
): Negotiation {
  const partner = state.schedule[round]!.partner;
  const c = state.countries[partner]!;
  const counter = openingOffer(state, partner, inventory);
  const chat: ChatLine[] = [
    { from: c.name, text: `Hi from ${c.name}! ${c.flag} Let’s make a deal.`, mood: 'happy' },
  ];
  if (counter) {
    const g = state.goods[counter.good];
    const h = state.goods[other(counter.good)];
    chat.push({
      from: c.name,
      text: `I can give you ${counter.give} ${g.emoji} for ${counter.get} ${h.emoji}. Or make me an offer!`,
      mood: 'neutral',
    });
  }
  return { partner, proposals: 0, status: 'open', counter, chat };
}

function aiTrade(
  state: TradeState,
  a: number,
  b: number,
  inventory: readonly Bundle[],
): TradeOffer | null {
  const ca = state.countries[a]!;
  const cb = state.countries[b]!;
  const costA = opportunityCost(ca, 0);
  const costB = opportunityCost(cb, 0);
  if (Math.abs(costA - costB) < 1e-9) return null;
  // The lower-cost producer of good 0 exports it.
  const [exporter, importer] = costA < costB ? [a, b] : [b, a];
  const good: GoodIndex = 0;
  const price = (costA + costB) / 2;
  const give = Math.floor(inventory[exporter]![good] * 0.35);
  const get = Math.min(Math.round(give * price), Math.floor(inventory[importer]![1] * 0.6));
  const offer: TradeOffer = { giver: exporter, receiver: importer, good, give, get };
  return canAfford(inventory, offer) ? offer : null;
}

// ---------------------------------------------------------------- reducer

export function tradeReducer(state: TradeState, action: TradeAction): TradeState {
  switch (action.type) {
    case 'allocate': {
      if (state.phase !== 'produce') return state;
      const w = Math.max(0, Math.min(state.countries[PLAYER]!.workers, Math.round(action.onFirst)));
      return { ...state, allocation: state.allocation.map((x, i) => (i === PLAYER ? w : x)) };
    }

    case 'produce': {
      if (state.phase !== 'produce') return state;
      const rng = createRng(state.seed);
      const allocation = state.countries.map((c, i) =>
        c.isPlayer ? state.allocation[i]! : aiAllocation(rng, state.countries, i),
      );
      const produced = state.countries.map((c, i) => produce(c, allocation[i]!));
      const next: TradeState = {
        ...state,
        seed: rng.state,
        allocation,
        produced,
        inventory: produced,
        phase: 'trade',
        round: 0,
      };
      return { ...next, negotiation: startNegotiation(next, 0, produced) };
    }

    case 'propose': {
      const n = state.negotiation;
      if (state.phase !== 'trade' || !n || n.status !== 'open') return state;
      const partner = state.countries[n.partner]!;
      const g = action.good;
      const h = other(g);
      const give = Math.floor(action.give);
      const get = Math.floor(action.get);
      const gName = state.goods[g];
      const hName = state.goods[h];
      const chat: ChatLine[] = [
        ...n.chat,
        { from: 'You', text: `I’ll give ${give} ${gName.emoji} for ${get} ${hName.emoji}.` },
      ];
      const proposals = n.proposals + 1;

      if (give <= 0 || get <= 0 || state.inventory[PLAYER]![g] < give) {
        chat.push({
          from: partner.name,
          text: `Hmm, you don’t have ${give} ${gName.emoji} to give.`,
          mood: 'surprised',
        });
        return { ...state, negotiation: { ...n, chat } };
      }

      const offer: TradeOffer = { giver: PLAYER, receiver: n.partner, good: g, give, get };
      const willing = maxPayment(partner, g, give);
      const stock = state.inventory[n.partner]![h];

      if (get <= willing && get <= stock) {
        const inventory = applyTrade(state.inventory, offer);
        chat.push({
          from: partner.name,
          text: `Deal! Pleasure trading with you. ✨`,
          mood: 'happy',
        });
        return {
          ...state,
          inventory,
          trades: [...state.trades, { ...offer, round: state.round, involvesPlayer: true }],
          negotiation: { ...n, proposals, status: 'deal', counter: null, chat },
        };
      }

      const pay = Math.min(willing, stock);
      if (pay < 1) {
        chat.push({
          from: partner.name,
          text: `Making ${gName.emoji} myself only costs me ${opportunityCost(partner, g).toFixed(2)} ${hName.emoji} each. Got any ${hName.emoji} to sell me instead?`,
          mood: 'worried',
        });
        const status: NegotiationStatus =
          proposals >= state.config.maxProposals ? 'stalled' : 'open';
        return { ...state, negotiation: { ...n, proposals, status, counter: null, chat } };
      }

      const counter: TradeOffer = { ...offer, get: pay };
      const stalled = proposals >= state.config.maxProposals;
      chat.push(
        stalled
          ? {
              from: partner.name,
              text: `My final offer: ${give} ${gName.emoji} for ${pay} ${hName.emoji}.`,
              mood: 'neutral',
            }
          : {
              from: partner.name,
              text: `Too pricey for me. How about ${pay} ${hName.emoji}?`,
              mood: 'neutral',
            },
      );
      return {
        ...state,
        negotiation: { ...n, proposals, status: stalled ? 'stalled' : 'open', counter, chat },
      };
    }

    case 'acceptCounter': {
      const n = state.negotiation;
      if (state.phase !== 'trade' || !n || !n.counter || n.status === 'deal') return state;
      if (!canAfford(state.inventory, n.counter)) return state;
      const inventory = applyTrade(state.inventory, n.counter);
      const partner = state.countries[n.partner]!;
      return {
        ...state,
        inventory,
        trades: [...state.trades, { ...n.counter, round: state.round, involvesPlayer: true }],
        negotiation: {
          ...n,
          status: 'deal',
          counter: null,
          chat: [
            ...n.chat,
            { from: 'You', text: 'Deal!' },
            { from: partner.name, text: 'Yay! 🎉', mood: 'happy' },
          ],
        },
      };
    }

    case 'finishRound': {
      if (state.phase !== 'trade') return state;
      const [a, b] = state.schedule[state.round]!.aiPair;
      let inventory: readonly Bundle[] = state.inventory;
      const trades = state.trades.slice();
      const ai = aiTrade(state, a, b, inventory);
      if (ai) {
        inventory = applyTrade(inventory, ai);
        trades.push({ ...ai, round: state.round, involvesPlayer: false });
      }
      const round = state.round + 1;
      if (round >= TRADE_ROUNDS) {
        return { ...state, inventory, trades, round, phase: 'results', negotiation: null };
      }
      const next: TradeState = { ...state, inventory, trades, round };
      return { ...next, negotiation: startNegotiation(next, round, inventory) };
    }
  }
}

// ---------------------------------------------------------------- analysis

export interface CountryOutcome {
  readonly country: Country;
  readonly autarky: Bundle;
  readonly produced: Bundle;
  readonly final: Bundle;
  readonly wellbeingAutarky: number;
  readonly wellbeingFinal: number;
  /** Relative change in wellbeing vs. going it alone. */
  readonly gain: number;
  readonly beyondPpf: boolean;
  readonly opportunityCost: Pair<number>;
}

export interface TradeSummary {
  readonly outcomes: readonly CountryOutcome[];
  readonly worldAutarky: Bundle;
  readonly worldProduced: Bundle;
  readonly absolute: Pair<readonly number[]>;
  readonly comparative: Pair<readonly number[]>;
}

export function summarizeTrade(state: TradeState): TradeSummary {
  const outcomes = state.countries.map((country, i): CountryOutcome => {
    const autarky = autarkyAllocation(country).bundle;
    const final = state.inventory[i]!;
    const wa = wellbeing(autarky);
    const wf = wellbeing(final);
    return {
      country,
      autarky,
      produced: state.produced[i]!,
      final,
      wellbeingAutarky: wa,
      wellbeingFinal: wf,
      gain: wa === 0 ? 0 : (wf - wa) / wa,
      beyondPpf: isBeyondPpf(country, final),
      opportunityCost: [opportunityCost(country, 0), opportunityCost(country, 1)],
    };
  });
  const total = (pick: (o: CountryOutcome) => Bundle): Bundle => [
    outcomes.reduce((s, o) => s + pick(o)[0], 0),
    outcomes.reduce((s, o) => s + pick(o)[1], 0),
  ];
  return {
    outcomes,
    worldAutarky: total((o) => o.autarky),
    worldProduced: total((o) => o.produced),
    absolute: [absoluteAdvantage(state.countries, 0), absoluteAdvantage(state.countries, 1)],
    comparative: [
      comparativeAdvantage(state.countries, 0),
      comparativeAdvantage(state.countries, 1),
    ],
  };
}
