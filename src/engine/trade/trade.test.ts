import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRADE_CONFIG,
  PLAYER,
  TRADE_ROUNDS,
  applyTrade,
  createTradeGame,
  maxPayment,
  minPayment,
  summarizeTrade,
  tradeReducer,
  type TradeState,
} from './engine';
import {
  absoluteAdvantage,
  autarkyAllocation,
  comparativeAdvantage,
  isBeyondPpf,
  maxOutput,
  opportunityCost,
  produce,
  wellbeing,
  type Producer,
} from './production';

const alpha: Producer = { workers: 10, productivity: [4, 2] }; // OC(good0) = 0.5
const beta: Producer = { workers: 10, productivity: [1, 1] }; // OC(good0) = 1

describe('production possibilities', () => {
  it('computes output and opportunity cost', () => {
    expect(maxOutput(alpha)).toEqual([40, 20]);
    expect(produce(alpha, 3)).toEqual([12, 14]);
    expect(produce(alpha, 99)).toEqual([40, 0]);
    expect(opportunityCost(alpha, 0)).toBe(0.5);
    expect(opportunityCost(alpha, 1)).toBe(2);
  });

  it('separates absolute from comparative advantage', () => {
    // alpha is better at both goods...
    expect(absoluteAdvantage([alpha, beta], 0)).toEqual([0]);
    expect(absoluteAdvantage([alpha, beta], 1)).toEqual([0]);
    // ...but beta has the comparative advantage in good 1.
    expect(comparativeAdvantage([alpha, beta], 0)).toEqual([0]);
    expect(comparativeAdvantage([alpha, beta], 1)).toEqual([1]);
  });

  it('finds the balanced autarky bundle and detects bundles beyond the PPF', () => {
    const { onFirst, bundle } = autarkyAllocation(alpha);
    expect(onFirst).toBe(5);
    expect(bundle).toEqual([20, 10]);
    expect(isBeyondPpf(alpha, [20, 10])).toBe(false);
    expect(isBeyondPpf(alpha, [21, 10])).toBe(true);
    expect(wellbeing([4, 9])).toBe(6);
  });
});

function playToResults(seed: number, strategy: (s: TradeState) => TradeState): TradeState {
  let s = createTradeGame({ seed, ...DEFAULT_TRADE_CONFIG });
  s = tradeReducer(s, { type: 'produce' });
  for (let r = 0; r < TRADE_ROUNDS; r++) {
    s = strategy(s);
    s = tradeReducer(s, { type: 'finishRound' });
  }
  return s;
}

describe('trade game', () => {
  it('creates four countries with distinct opportunity costs', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = createTradeGame({ seed, ...DEFAULT_TRADE_CONFIG });
      const costs = s.countries.map((c) => opportunityCost(c, 0).toFixed(6));
      expect(new Set(costs).size).toBe(4);
      expect(s.schedule.map((x) => x.partner).sort()).toEqual([1, 2, 3]);
    }
  });

  it('is deterministic for a seed', () => {
    const a = playToResults(11, (s) => tradeReducer(s, { type: 'acceptCounter' }));
    const b = playToResults(11, (s) => tradeReducer(s, { type: 'acceptCounter' }));
    expect(a).toEqual(b);
  });

  it('conserves goods: trade only moves units between countries', () => {
    const s = playToResults(23, (st) => tradeReducer(st, { type: 'acceptCounter' }));
    expect(s.phase).toBe('results');
    for (const g of [0, 1] as const) {
      const produced = s.produced.reduce((t, b) => t + b[g], 0);
      const held = s.inventory.reduce((t, b) => t + b[g], 0);
      expect(held).toBe(produced);
    }
    s.inventory.forEach((b) => expect(Math.min(...b)).toBeGreaterThanOrEqual(0));
  });

  it('partners accept offers inside their opportunity cost and counter otherwise', () => {
    let s = createTradeGame({ seed: 5, ...DEFAULT_TRADE_CONFIG });
    s = tradeReducer(s, { type: 'allocate', onFirst: 5 });
    s = tradeReducer(s, { type: 'produce' });
    const partner = s.countries[s.negotiation!.partner]!;
    const good = s.inventory[PLAYER]![0] > 0 ? 0 : 1;
    const willing = maxPayment(partner, good, 1);
    if (willing >= 1 && s.inventory[partner.id]![good === 0 ? 1 : 0] >= willing) {
      const ok = tradeReducer(s, { type: 'propose', good, give: 1, get: willing });
      expect(ok.negotiation!.status).toBe('deal');
    }
    const greedy = tradeReducer(s, { type: 'propose', good, give: 1, get: 999 });
    expect(greedy.negotiation!.status).not.toBe('deal');
    expect(greedy.inventory).toEqual(s.inventory);
  });

  it('stalls after the proposal limit', () => {
    let s = createTradeGame({ seed: 8, ...DEFAULT_TRADE_CONFIG, maxProposals: 2 });
    s = tradeReducer(s, { type: 'produce' });
    const good = s.inventory[PLAYER]![0] > 0 ? 0 : 1;
    s = tradeReducer(s, { type: 'propose', good, give: 1, get: 999 });
    s = tradeReducer(s, { type: 'propose', good, give: 1, get: 999 });
    expect(s.negotiation!.status).toBe('stalled');
  });

  it('ignores actions in the wrong phase', () => {
    const s = createTradeGame({ seed: 2, ...DEFAULT_TRADE_CONFIG });
    expect(tradeReducer(s, { type: 'finishRound' })).toBe(s);
    expect(tradeReducer(s, { type: 'acceptCounter' })).toBe(s);
  });

  it('min and max payments bracket the opportunity cost', () => {
    const s = createTradeGame({ seed: 4, ...DEFAULT_TRADE_CONFIG });
    const c = s.countries[1]!;
    expect(maxPayment(c, 0, 10)).toBeLessThanOrEqual(10 * opportunityCost(c, 0));
    expect(minPayment(c, 0, 10)).toBeGreaterThanOrEqual(10 * opportunityCost(c, 0));
  });

  it('applyTrade swaps the right goods', () => {
    const inv = applyTrade(
      [
        [10, 0],
        [0, 10],
      ],
      { giver: 0, receiver: 1, good: 0, give: 4, get: 3 },
    );
    expect(inv).toEqual([
      [6, 3],
      [4, 7],
    ]);
  });

  it('specialization raises world output when countries follow comparative advantage', () => {
    let gains = 0;
    for (let seed = 1; seed <= 30; seed++) {
      let s = createTradeGame({ seed, ...DEFAULT_TRADE_CONFIG });
      const cheapest = comparativeAdvantage(s.countries, 0).includes(PLAYER);
      s = tradeReducer(s, { type: 'allocate', onFirst: cheapest ? 10 : 0 });
      s = tradeReducer(s, { type: 'produce' });
      const sum = summarizeTrade(s);
      const auto = sum.worldAutarky[0] + sum.worldAutarky[1];
      const prod = sum.worldProduced[0] + sum.worldProduced[1];
      if (prod >= auto) gains++;
    }
    expect(gains).toBeGreaterThan(20);
  });
});
