import { useState, type CSSProperties } from 'react';
import { SPECIES } from '@/engine';
import { GAMES } from '@/games/registry';
import { Chibi } from './art/Chibi';
import { SPECIES_LABEL } from './art/species';
import { Button, Chip } from './components';
import { usePlayer } from './lib/player';
import type { Progress } from './lib/progress';

export function Home({
  progress,
  onPlay,
  onTeachers,
}: {
  progress: Progress;
  onPlay: (id: string) => void;
  onTeachers: () => void;
}) {
  const { player, setPlayer } = usePlayer();
  const [name, setName] = useState(player.name === 'You' ? '' : player.name);

  return (
    <div className="home">
      <section className="hero">
        <div className="hero__copy">
          <h1 className="wordmark">Chibinomics</h1>
          <p className="hero__lede">
            Five short games where a classroom of tiny critters trades, bargains, fishes and
            pollutes, and the big ideas of economics fall out of what you all decide.
          </p>
          <div className="row">
            <Button size="big" onClick={() => onPlay(GAMES[0]!.id)}>
              Start with Trade Wars
            </Button>
            <Button variant="secondary" onClick={onTeachers}>
              Teacher guide
            </Button>
          </div>
        </div>
        <div className="hero__cast" aria-hidden="true">
          {GAMES.map((g, i) => (
            <div
              key={g.id}
              className="hero__critter"
              style={{ '--delay': `${i * 0.3}s` } as CSSProperties}
            >
              <Chibi
                species={g.mascot}
                mood={i % 2 ? 'happy' : 'neutral'}
                holding={g.prop}
                size={i === 2 ? 118 : 92}
                bob
              />
            </div>
          ))}
        </div>
      </section>

      <section className="panel me" aria-labelledby="me-title">
        <h2 id="me-title" className="panel__title">
          Who are you playing as?
        </h2>
        <div className="me__row">
          <Chibi species={player.species} mood="happy" size={72} hopKey={player.species} />
          <div className="field" style={{ flex: '1 1 180px' }}>
            <label className="field__label" htmlFor="player-name">
              Name
            </label>
            <input
              id="player-name"
              className="input"
              maxLength={16}
              placeholder="You"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setPlayer({ ...player, name })}
            />
          </div>
          <div className="segmented" role="radiogroup" aria-label="Mascot">
            {SPECIES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={player.species === s}
                aria-pressed={player.species === s}
                aria-label={SPECIES_LABEL[s]}
                title={SPECIES_LABEL[s]}
                onClick={() => setPlayer({ name, species: s })}
                style={{ padding: 4 }}
              >
                <Chibi species={s} size={34} mood={player.species === s ? 'happy' : 'neutral'} />
              </button>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="games-title">
        <h2 id="games-title" className="path-title">
          The five games, in teaching order
        </h2>
        <ol className="path">
          {GAMES.map((g) => {
            const rec = progress[g.id];
            return (
              <li
                key={g.id}
                className="level"
                style={{ '--accent': g.accent, '--accent-deep': g.accentDeep } as CSSProperties}
              >
                <div className="level__badge">
                  <Chibi
                    species={g.mascot}
                    mood={rec ? 'happy' : 'neutral'}
                    holding={g.prop}
                    size={88}
                  />
                </div>
                <span className="level__num" aria-hidden="true">
                  {g.number}
                </span>
                <div className="level__body">
                  <h3>{g.title}</h3>
                  <p>{g.tagline}</p>
                  <div className="row" style={{ gap: 6 }}>
                    {g.concepts.map((c) => (
                      <Chip key={c} tone="accent">
                        {c}
                      </Chip>
                    ))}
                    <Chip>About {g.minutes} min</Chip>
                    {rec ? <Chip tone="good">Played {rec.plays}×</Chip> : null}
                  </div>
                </div>
                <Button onClick={() => onPlay(g.id)} aria-label={`Play ${g.title}`}>
                  {rec ? 'Play again' : 'Play'}
                </Button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
