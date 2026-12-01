import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { Species } from '@/engine';

export interface GameProps {
  /** Return to the game picker. */
  readonly onExit: () => void;
  /** Save a finished game. `score` is the player’s headline number, if any. */
  readonly onFinish: (score: number | null) => void;
}

export interface GameMeta {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly tagline: string;
  readonly concepts: readonly string[];
  readonly minutes: number;
  readonly mascot: Species;
  readonly prop: string;
  readonly accent: string;
  readonly accentDeep: string;
  readonly component: LazyExoticComponent<ComponentType<GameProps>>;
}

export const GAMES: readonly GameMeta[] = [
  {
    id: 'trade',
    number: 1,
    title: 'Trade Wars',
    tagline: 'Run a tiny country, specialize, and haggle with three neighbors.',
    concepts: ['Opportunity cost', 'Comparative advantage', 'Gains from trade'],
    minutes: 15,
    mascot: 'bunny',
    prop: '🍎',
    accent: '#8fb8ff',
    accentDeep: '#3e7fe6',
    component: lazy(() => import('./trade/TradeGame')),
  },
  {
    id: 'nash',
    number: 2,
    title: 'Nash Showdown',
    tagline: 'Outsmart a rival over eight rounds. Promises are cheap.',
    concepts: ['Nash equilibrium', 'Prisoner’s dilemma', 'Repeated games'],
    minutes: 10,
    mascot: 'fox',
    prop: '🥐',
    accent: '#b49cff',
    accentDeep: '#7a5ad8',
    component: lazy(() => import('./nash/NashGame')),
  },
  {
    id: 'market',
    number: 3,
    title: 'Mochi Market',
    tagline: 'Buy or sell mochi in a live auction and watch a price appear.',
    concepts: ['Supply and demand', 'Equilibrium', 'Shortage and surplus'],
    minutes: 15,
    mascot: 'chick',
    prop: '🍡',
    accent: '#ffdc73',
    accentDeep: '#b07a0a',
    component: lazy(() => import('./market/MarketGame')),
  },
  {
    id: 'commons',
    number: 4,
    title: 'The Commons',
    tagline: 'Share a pond with four fishers. Will it last the season?',
    concepts: ['Tragedy of the commons', 'Free riding', 'Collective action'],
    minutes: 12,
    mascot: 'penguin',
    prop: '🐟',
    accent: '#7fe0c2',
    accentDeep: '#1f9e7a',
    component: lazy(() => import('./commons/CommonsGame')),
  },
  {
    id: 'factory',
    number: 5,
    title: 'The Factory',
    tagline: 'Make plushies for profit while the smoke drifts over everyone.',
    concepts: ['Negative externalities', 'Social cost', 'Pigouvian tax'],
    minutes: 12,
    mascot: 'bear',
    prop: '🏭',
    accent: '#ff8fb8',
    accentDeep: '#e5508c',
    component: lazy(() => import('./factory/FactoryGame')),
  },
];

export const findGame = (id: string): GameMeta | undefined => GAMES.find((g) => g.id === id);
