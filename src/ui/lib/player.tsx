import { createContext, useContext, useState, type ReactNode } from 'react';
import { SPECIES, type Species } from '@/engine';
import { load, save } from './storage';

export interface PlayerProfile {
  readonly name: string;
  readonly species: Species;
}

const DEFAULT: PlayerProfile = { name: 'You', species: 'bunny' };

const isProfile = (v: unknown): v is PlayerProfile =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as PlayerProfile).name === 'string' &&
  SPECIES.includes((v as PlayerProfile).species);

interface PlayerContextValue {
  readonly player: PlayerProfile;
  readonly setPlayer: (p: PlayerProfile) => void;
}

const PlayerContext = createContext<PlayerContextValue>({ player: DEFAULT, setPlayer: () => {} });

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [player, setState] = useState<PlayerProfile>(() => load('player', DEFAULT, isProfile));
  const setPlayer = (p: PlayerProfile) => {
    const clean = { name: p.name.trim().slice(0, 16) || 'You', species: p.species };
    setState(clean);
    save('player', clean);
  };
  return <PlayerContext.Provider value={{ player, setPlayer }}>{children}</PlayerContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const usePlayer = () => useContext(PlayerContext);

/** Engine-facing cast options for the current player. */
// eslint-disable-next-line react-refresh/only-export-components
export const castOptions = (p: PlayerProfile) => ({ playerName: p.name, playerSpecies: p.species });

/** Fresh random seed for a new game. */
// eslint-disable-next-line react-refresh/only-export-components
export const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);
