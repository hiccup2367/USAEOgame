/**
 * Seeded, serializable pseudo-random number generator (mulberry32).
 *
 * Every engine stores a single 32-bit integer seed in its state. A reducer
 * creates an Rng from that seed, draws what it needs, and writes `rng.state`
 * back. That keeps reducers pure: the same state plus the same action always
 * produces the same next state, which makes games replayable and testable.
 */
export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform integer in [min, max], both inclusive. */
  int(min: number, max: number): number;
  /** Uniform float in [min, max). */
  float(min: number, max: number): number;
  /** True with probability `p`. */
  chance(p: number): boolean;
  /** One element of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** A shuffled copy (Fisher-Yates). The input is not mutated. */
  shuffle<T>(items: readonly T[]): T[];
  /** Current internal state, to be stored back into game state. */
  readonly state: number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;

  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min, max) {
      if (max < min) throw new RangeError(`int(${min}, ${max}): max < min`);
      return min + Math.floor(next() * (max - min + 1));
    },
    float(min, max) {
      return min + next() * (max - min);
    },
    chance(p) {
      return next() < p;
    },
    pick(items) {
      if (items.length === 0) throw new RangeError('pick() from an empty array');
      return items[Math.floor(next() * items.length)]!;
    },
    shuffle(items) {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
    get state() {
      return s;
    },
  };
}

/** Stable 32-bit hash (FNV-1a) so a human-friendly seed like "period-3" maps to a number. */
export function seedFromString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Run `fn` with an Rng seeded from `seed` and return its result plus the
 * advanced seed. This is the one idiom reducers use to stay pure.
 */
export function withRng<T>(seed: number, fn: (rng: Rng) => T): [T, number] {
  const rng = createRng(seed);
  const value = fn(rng);
  return [value, rng.state];
}
