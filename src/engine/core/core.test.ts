import { describe, expect, it } from 'vitest';
import { makeCast } from './cast';
import { argmax, clamp, mean, proportionalSplit, round, sum } from './math';
import { createRng, seedFromString, withRng } from './rng';

describe('rng', () => {
  it('is deterministic for a given seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 20 }, () => a.next());
    const ys = Array.from({ length: 20 }, () => b.next());
    expect(xs).toEqual(ys);
  });

  it('resumes exactly from its stored state', () => {
    const a = createRng(7);
    a.next();
    a.next();
    const resumed = createRng(a.state);
    expect(resumed.next()).toBe(a.next());
  });

  it('keeps int() inside inclusive bounds and hits both ends', () => {
    const r = createRng(1);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = r.int(3, 6);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });

  it('shuffles without mutating and keeps every element', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = createRng(3).shuffle(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect(out.slice().sort()).toEqual(input);
  });

  it('rejects impossible requests', () => {
    expect(() => createRng(1).pick([])).toThrow();
    expect(() => createRng(1).int(5, 2)).toThrow();
  });

  it('hashes strings stably and threads state through withRng', () => {
    expect(seedFromString('abc')).toBe(seedFromString('abc'));
    expect(seedFromString('abc')).not.toBe(seedFromString('abd'));
    const [v, s] = withRng(9, (r) => r.int(0, 100));
    expect(typeof v).toBe('number');
    expect(s).not.toBe(9);
  });
});

describe('math', () => {
  it('basic helpers', () => {
    expect(sum([1, 2, 3])).toBe(6);
    expect(mean([])).toBe(0);
    expect(mean([2, 4])).toBe(3);
    expect(clamp(12, 0, 10)).toBe(10);
    expect(round(0.1 + 0.2)).toBe(0.3);
    expect(argmax(['a', 'bbb', 'cc'], (s) => s.length)).toBe(1);
  });

  it('proportionalSplit never over-allocates and sums exactly', () => {
    expect(proportionalSplit(10, [2, 3])).toEqual([2, 3]);
    const parts = proportionalSplit(10, [10, 10, 5]);
    expect(sum(parts)).toBe(10);
    parts.forEach((p, i) => expect(p).toBeLessThanOrEqual([10, 10, 5][i]!));
    expect(proportionalSplit(0, [3, 3])).toEqual([0, 0]);
  });
});

describe('cast', () => {
  it('puts the player first and gives everyone unique names', () => {
    const cast = makeCast(createRng(5), 6, { playerSpecies: 'fox' });
    expect(cast[0]!.isPlayer).toBe(true);
    expect(cast[0]!.species).toBe('fox');
    expect(new Set(cast.map((c) => c.name)).size).toBe(6);
    expect(cast.slice(1).every((c) => c.species !== 'fox')).toBe(true);
  });
});
