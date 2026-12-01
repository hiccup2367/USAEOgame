/** Cast of original chibi mascots. The UI maps each to an SVG character. */
export type Species = 'bunny' | 'cat' | 'bear' | 'frog' | 'penguin' | 'fox' | 'chick' | 'panda';

export const SPECIES: readonly Species[] = [
  'bunny',
  'cat',
  'bear',
  'frog',
  'penguin',
  'fox',
  'chick',
  'panda',
];

export type Mood = 'happy' | 'neutral' | 'worried' | 'sad' | 'smug' | 'surprised';

/** A non-player participant. Every game’s AI classmates extend this. */
export interface Character {
  readonly id: string;
  readonly name: string;
  readonly species: Species;
  readonly isPlayer: boolean;
}

/** A line of in-game dialogue, rendered as a speech bubble. */
export interface ChatLine {
  readonly from: string;
  readonly text: string;
  readonly mood?: Mood;
}

export const CLASSMATE_NAMES: readonly string[] = [
  'Mochi',
  'Pip',
  'Biscuit',
  'Tofu',
  'Juniper',
  'Nori',
  'Pudding',
  'Clover',
  'Waffles',
  'Sprout',
  'Dumpling',
  'Pebble',
  'Maple',
  'Bao',
  'Sesame',
  'Plum',
];
