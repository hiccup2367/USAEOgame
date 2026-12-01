import { useCallback, useState } from 'react';
import { load, save } from './storage';

export interface GameRecord {
  readonly plays: number;
  readonly best: number | null;
  readonly lastPlayed: string;
}

export type Progress = Readonly<Record<string, GameRecord>>;

const isProgress = (v: unknown): v is Progress =>
  typeof v === 'object' &&
  v !== null &&
  Object.values(v).every(
    (r) => typeof r === 'object' && r !== null && typeof (r as GameRecord).plays === 'number',
  );

export function useProgress() {
  const [progress, setProgress] = useState<Progress>(() => load('progress', {}, isProgress));
  const record = useCallback((gameId: string, score: number | null) => {
    setProgress((prev) => {
      const old = prev[gameId];
      const best =
        score === null
          ? (old?.best ?? null)
          : old?.best == null
            ? score
            : Math.max(old.best, score);
      const next: Progress = {
        ...prev,
        [gameId]: { plays: (old?.plays ?? 0) + 1, best, lastPlayed: new Date().toISOString() },
      };
      save('progress', next);
      return next;
    });
  }, []);
  return { progress, record };
}
