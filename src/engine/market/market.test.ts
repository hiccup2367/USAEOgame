import { describe, expect, it } from 'vitest';
import { equilibrium, imbalanceAt, quantityDemanded, quantitySupplied, stepCurve } from './curves';
import {
  DEFAULT_MARKET_CONFIG,
  createMarketGame,
  equilibriumFor,
  limitOf,
  marketReducer,
  player,
  summarizeMarket,
  type MarketConfig,
  type MarketState,
} from './engine';

describe('curves', () => {
  const values = [100, 80, 60, 40];
  const costs = [30, 50, 70, 90];

  it('finds the competitive equilibrium', () => {
    const eq = equilibrium(values, costs);
    expect(eq.quantity).toBe(2);
    expect(eq.priceLow).toBe(60);
    expect(eq.priceHigh).toBe(70);
    expect(eq.maxSurplus).toBe(70 + 30);
  });

  it('handles a market with no gains from trade', () => {
    expect(equilibrium([10], [20]).quantity).toBe(0);
  });

  it('reports shortages and surpluses away from equilibrium', () => {
    expect(quantityDemanded(values, 50)).toBe(3);
    expect(quantitySupplied(costs, 50)).toBe(2);
    expect(imbalanceAt(values, costs, 40)).toEqual({ kind: 'shortage', amount: 3 });
    expect(imbalanceAt(values, costs, 95)).toEqual({ kind: 'surplus', amount: 3 });
    expect(imbalanceAt(values, costs, 65)).toEqual({ kind: 'balanced' });
  });

  it('draws step curves with two points per unit', () => {
    const d = stepCurve(values, 'demand');
    expect(d).toHaveLength(8);
    expect(d[0]).toEqual({ q: 0, p: 100 });
    expect(stepCurve(costs, 'supply')[0]).toEqual({ q: 0, p: 30 });
  });
});

const config = (over: Partial<MarketConfig> = {}): MarketConfig => ({
  seed: 12,
  playerSide: 'buyer',
  ...DEFAULT_MARKET_CONFIG,
  ...over,
});

function runAll(s: MarketState): MarketState {
  while (s.phase !== 'results') {
    if (s.phase === 'briefing') s = marketReducer(s, { type: 'open' });
    else if (s.phase === 'trading') s = marketReducer(s, { type: 'fastForward' });
    else s = marketReducer(s, { type: 'continue' });
  }
  return s;
}

describe('double auction', () => {
  it('sets the player up on the requested side', () => {
    expect(player(createMarketGame(config({ playerSide: 'seller' }))).side).toBe('seller');
    const s = createMarketGame(config());
    expect(s.traders.filter((t) => t.side === 'buyer')).toHaveLength(8);
    expect(s.traders.filter((t) => t.isPlayer)).toHaveLength(1);
  });

  it('never makes anyone trade at a loss and each trader trades at most once per period', () => {
    const s = runAll(createMarketGame(config()));
    for (const tx of s.transactions) {
      const buyer = s.traders.find((t) => t.id === tx.buyerId)!;
      const seller = s.traders.find((t) => t.id === tx.sellerId)!;
      expect(tx.price).toBeLessThanOrEqual(limitOf(s, buyer, tx.period));
      expect(tx.price).toBeGreaterThanOrEqual(limitOf(s, seller, tx.period));
    }
    for (let p = 0; p < s.config.periods; p++) {
      const ids = s.transactions
        .filter((t) => t.period === p)
        .flatMap((t) => [t.buyerId, t.sellerId]);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('converges near equilibrium with high efficiency', () => {
    let efficiency = 0;
    let priceGap = 0;
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const seed of seeds) {
      const s = runAll(createMarketGame(config({ seed, shock: 'none' })));
      const last = summarizeMarket(s)[s.config.periods - 1]!;
      efficiency += last.efficiency;
      priceGap += Math.abs((last.averagePrice ?? 0) - last.equilibrium.priceMid);
    }
    expect(efficiency / seeds.length).toBeGreaterThan(0.75);
    expect(priceGap / seeds.length).toBeLessThan(15);
  });

  it('a demand shock raises the equilibrium price', () => {
    const s = createMarketGame(config({ shock: 'demand-up' }));
    expect(equilibriumFor(s, 2).priceMid).toBeGreaterThan(equilibriumFor(s, 1).priceMid);
    const c = createMarketGame(config({ shock: 'cost-up' }));
    expect(equilibriumFor(c, 3).quantity).toBeLessThanOrEqual(equilibriumFor(c, 0).quantity);
  });

  it('blocks money-losing quotes and explains why', () => {
    let s = marketReducer(createMarketGame(config()), { type: 'open' });
    const value = limitOf(s, player(s), 0);
    s = marketReducer(s, { type: 'quote', price: value + 5 });
    expect(s.notice).toMatch(/lose you money/);
    s = marketReducer(s, { type: 'acceptBest' });
    expect(s.notice).not.toBeNull();
  });

  it('lets the player post a bid and trade by accepting an ask', () => {
    let s = marketReducer(createMarketGame(config({ seed: 99 })), { type: 'open' });
    s = marketReducer(s, { type: 'quote', price: 5 });
    expect(s.bestBid?.traderId).toBe(s.playerId);
    for (let i = 0; i < 200 && !s.bestAsk; i++) s = marketReducer(s, { type: 'tick' });
    if (s.bestAsk && s.bestAsk.price <= limitOf(s, player(s), 0) && s.phase === 'trading') {
      s = marketReducer(s, { type: 'acceptBest' });
      expect(s.done).toContain(s.playerId);
    }
  });

  it('is deterministic', () => {
    expect(runAll(createMarketGame(config()))).toEqual(runAll(createMarketGame(config())));
  });
});
