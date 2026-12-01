import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMMONS_CONFIG,
  commonsReducer,
  createCommonsGame,
  quotaFor,
  summarizeCommons,
  type CommonsConfig,
  type CommonsState,
} from './engine';
import {
  DEFAULT_RESOURCE,
  maxSustainableYield,
  nextStock,
  regrowth,
  sustainableHarvest,
} from './resource';

describe('resource dynamics', () => {
  it('regrows fastest at half capacity and not at all when empty or full', () => {
    const half = regrowth(50, DEFAULT_RESOURCE);
    expect(half).toBeCloseTo(maxSustainableYield(DEFAULT_RESOURCE));
    expect(regrowth(0, DEFAULT_RESOURCE)).toBe(0);
    expect(regrowth(100, DEFAULT_RESOURCE)).toBe(0);
    expect(regrowth(30, DEFAULT_RESOURCE)).toBeGreaterThan(regrowth(15, DEFAULT_RESOURCE) * 2);
  });

  it('caps the stock at capacity and floors it at zero', () => {
    expect(nextStock(100, 0, DEFAULT_RESOURCE)).toBe(100);
    expect(nextStock(10, 50, DEFAULT_RESOURCE)).toBe(0);
  });

  it('sustainable harvest keeps the stock steady', () => {
    const h = sustainableHarvest(50, DEFAULT_RESOURCE);
    expect(nextStock(50, h, DEFAULT_RESOURCE)).toBeGreaterThanOrEqual(50);
    expect(nextStock(50, h + 1, DEFAULT_RESOURCE)).toBeLessThan(50);
  });
});

const cfg = (over: Partial<CommonsConfig> = {}): CommonsConfig => ({
  seed: 4,
  ...DEFAULT_COMMONS_CONFIG,
  ...over,
});

function playAll(s: CommonsState, take: number, limit = 3): CommonsState {
  while (s.step !== 'results') {
    if (s.step === 'intro') s = commonsReducer(s, { type: 'begin' });
    else if (s.step === 'talk') s = commonsReducer(s, { type: 'propose', limit });
    else if (s.step === 'decide') s = commonsReducer(s, { type: 'harvest', amount: take });
    else s = commonsReducer(s, { type: 'continue' });
  }
  return s;
}

describe('commons game', () => {
  it('walks through every phase and round', () => {
    const s = playAll(createCommonsGame(cfg()), 3);
    expect(s.history).toHaveLength(9);
    expect(summarizeCommons(s).map((p) => p.rule)).toEqual(['open', 'agreement', 'quota']);
  });

  it('never hands out more than the stock', () => {
    const s = playAll(createCommonsGame(cfg({ startStock: 12 })), 10);
    for (const r of s.history)
      expect(r.catches.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(r.stockBefore);
  });

  it('enforces the quota on everyone', () => {
    const s = playAll(createCommonsGame(cfg()), 10);
    const q = quotaFor(s.config);
    s.history
      .filter((r) => r.rule === 'quota')
      .forEach((r) => r.catches.forEach((c) => expect(c).toBeLessThanOrEqual(q)));
  });

  it('the quota phase leaves more of the resource than the free-for-all', () => {
    let better = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const [open, , quota] = summarizeCommons(playAll(createCommonsGame(cfg({ seed })), 3));
      if (quota!.endStock >= open!.endStock) better++;
    }
    expect(better).toBeGreaterThanOrEqual(18);
  });

  it('free riders break the handshake deal', () => {
    const s = playAll(createCommonsGame(cfg()), 2, 3);
    const deal = summarizeCommons(s).find((p) => p.rule === 'agreement')!;
    const freeRider = s.group.find((h) => h.personality === 'freeRider')!;
    expect(deal.limitBreakers).toContain(freeRider.id);
  });

  it('a lowball proposal can fail to reach a deal', () => {
    let s = createCommonsGame(cfg({ phases: ['agreement'] }));
    s = commonsReducer(s, { type: 'begin' });
    expect(s.step).toBe('talk');
    s = commonsReducer(s, { type: 'propose', limit: 0 });
    expect(s.step).toBe('decide');
    expect(s.chat.length).toBeGreaterThan(2);
  });

  it('restocks between phases only when configured', () => {
    const fresh = playAll(createCommonsGame(cfg({ restockEachPhase: true })), 10);
    expect(summarizeCommons(fresh)[1]!.startStock).toBe(70);
    const carried = playAll(createCommonsGame(cfg({ restockEachPhase: false })), 10);
    const [a, b] = summarizeCommons(carried);
    expect(b!.startStock).toBe(a!.endStock);
  });
});
