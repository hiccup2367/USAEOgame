import type { Rng } from './rng';
import { CLASSMATE_NAMES, SPECIES, type Character, type Species } from './types';

export interface CastOptions {
  readonly playerName?: string;
  readonly playerSpecies?: Species;
}

/**
 * Build `n` characters with unique names and species where possible.
 * Index 0 is always the player.
 */
export function makeCast(rng: Rng, n: number, opts: CastOptions = {}): Character[] {
  const names = rng.shuffle(CLASSMATE_NAMES);
  const playerSpecies = opts.playerSpecies ?? 'bunny';
  const species = rng.shuffle(SPECIES.filter((s) => s !== playerSpecies));
  const cast: Character[] = [
    { id: 'p0', name: opts.playerName ?? 'You', species: playerSpecies, isPlayer: true },
  ];
  for (let i = 1; i < n; i++) {
    cast.push({
      id: `p${i}`,
      name: names[(i - 1) % names.length]!,
      species: species[(i - 1) % species.length]!,
      isPlayer: false,
    });
  }
  return cast;
}
