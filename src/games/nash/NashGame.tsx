import { useEffect, useReducer, useState } from 'react';
import { nash, type Mood } from '@/engine';
import { Chibi } from '@/ui/art/Chibi';
import { XYChart } from '@/ui/charts/XYChart';
import { SERIES } from '@/ui/charts/scale';
import {
  Button,
  Callout,
  ChatLog,
  Chip,
  Field,
  GameShell,
  Lesson,
  Panel,
  RoundTrack,
  Segmented,
  Stat,
  Stepper,
} from '@/ui/components';
import { pct } from '@/ui/lib/format';
import { castOptions, newSeed, usePlayer } from '@/ui/lib/player';
import type { GameProps } from '../registry';

const ACCENT = '#b49cff';
const ACCENT_DEEP = '#7a5ad8';

type Settings = { scenarioId: string; rounds: number; personality: nash.Personality | 'random' };

export default function NashGame({ onExit, onFinish }: GameProps) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings>({
    scenarioId: 'price-war',
    rounds: 8,
    personality: 'random',
  });
  const [gameKey, setGameKey] = useState(0);
  const scenario = nash.findScenario(draft.scenarioId);

  if (!settings) {
    return (
      <GameShell accent={ACCENT} accentDeep={ACCENT_DEEP} title="Nash Showdown" onExit={onExit}>
        <div className="grid-2">
          <Panel title="Pick a showdown">
            <div className="stack">
              <Segmented
                label="Scenario"
                options={nash.SCENARIOS.map((s) => ({ value: s.id, label: s.title }))}
                value={draft.scenarioId}
                onChange={(scenarioId) => setDraft({ ...draft, scenarioId })}
              />
              <p style={{ margin: 0 }}>{scenario.story}</p>
              <PayoffMatrix scenario={scenario} />
            </div>
          </Panel>
          <Panel title="Rules">
            <ul style={{ paddingLeft: 20, marginTop: 0 }}>
              <li>Each round you both choose in secret, then reveal at the same time.</li>
              <li>Between rounds you can chat. Promises are not binding.</li>
              <li>Your rival has a hidden personality. Figure it out from how they play.</li>
            </ul>
            <div className="stack">
              <Field label="Rounds">
                <Stepper
                  label="Rounds"
                  value={draft.rounds}
                  min={3}
                  max={15}
                  onChange={(rounds) => setDraft({ ...draft, rounds })}
                />
              </Field>
              <Field
                label="Rival personality (teacher setting)"
                hint="Keep it hidden for the full puzzle."
              >
                <select
                  className="input"
                  value={draft.personality}
                  onChange={(e) =>
                    setDraft({ ...draft, personality: e.target.value as Settings['personality'] })
                  }
                >
                  <option value="random">Hidden and random</option>
                  {Object.entries(nash.PERSONALITIES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </Field>
              <div>
                <Button size="big" onClick={() => setSettings(draft)}>
                  Meet your rival
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </GameShell>
    );
  }

  return (
    <NashPlay
      key={gameKey}
      settings={settings}
      onExit={onExit}
      onFinish={onFinish}
      onReplay={() => setGameKey((k) => k + 1)}
      onSetup={() => setSettings(null)}
    />
  );
}

function PayoffMatrix({
  scenario,
  highlight,
  showSolution,
}: {
  scenario: nash.Scenario;
  highlight?: nash.Cell;
  showSolution?: boolean;
}) {
  const eq = nash.pureNashEquilibria(scenario);
  const opt = nash.socialOptima(scenario);
  const isIn = (cells: readonly nash.Cell[], r: number, c: number) =>
    cells.some(([a, b]) => a === r && b === c);
  return (
    <div className="table-scroll">
      <table className="matrix">
        <caption className="small muted" style={{ captionSide: 'bottom', marginTop: 6 }}>
          Each cell shows <strong>your points</strong> / their points.
        </caption>
        <thead>
          <tr>
            <th />
            {scenario.actions[1].map((a, c) => (
              <th key={a} scope="col">
                {scenario.roles[1]}: {scenario.icons[c]} {a}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {scenario.actions[0].map((a, r) => (
            <tr key={a}>
              <th scope="row">
                You: {scenario.icons[r]} {a}
              </th>
              {scenario.actions[1].map((_, c) => {
                const [mine, theirs] = nash.payoffAt(scenario, r, c);
                const hit = highlight && highlight[0] === r && highlight[1] === c;
                const isEq = showSolution && isIn(eq, r, c);
                const isOpt = showSolution && isIn(opt.cells, r, c);
                return (
                  <td key={c} className={`${hit ? 'is-hit' : ''} ${isEq ? 'is-eq' : ''}`}>
                    <strong>{mine}</strong> / {theirs}
                    {isEq ? <div className="small">⚖️ Nash equilibrium</div> : null}
                    {isOpt ? <div className="small">💞 Best together</div> : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NashPlay({
  settings,
  onExit,
  onFinish,
  onReplay,
  onSetup,
}: GameProps & { settings: Settings; onReplay: () => void; onSetup: () => void }) {
  const { player } = usePlayer();
  const [state, dispatch] = useReducer(nash.nashReducer, null, () =>
    nash.createNashGame({
      seed: newSeed(),
      scenarioId: settings.scenarioId,
      rounds: settings.rounds,
      player: castOptions(player),
      ...(settings.personality === 'random' ? {} : { personality: settings.personality }),
    }),
  );
  const finished = state.phase === 'results';
  useEffect(() => {
    if (finished) onFinish(nash.summarizeNash(state).playerTotal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const g = state.scenario;
  const last = state.history[state.history.length - 1];
  const showingLast = state.phase === 'reveal' || state.phase === 'talk';
  const you = state.history.reduce((s, r) => s + r.payoff[0], 0);
  const them = state.history.reduce((s, r) => s + r.payoff[1], 0);
  const mood = (mine: boolean): Mood => {
    if (!showingLast || !last) return 'neutral';
    const [a, b] = last.payoff;
    const me = mine ? a : b;
    const other = mine ? b : a;
    if (me > other) return mine ? 'happy' : 'smug';
    if (me < other) return 'sad';
    return me >= nash.payoffAt(g, g.cooperate, g.cooperate)[0] ? 'happy' : 'worried';
  };

  if (state.phase === 'results') {
    return (
      <GameShell accent={ACCENT} accentDeep={ACCENT_DEEP} title="Nash Showdown" onExit={onExit}>
        <NashResults state={state} onReplay={onReplay} onSetup={onSetup} />
      </GameShell>
    );
  }

  return (
    <GameShell
      accent={ACCENT}
      accentDeep={ACCENT_DEEP}
      title={g.title}
      onExit={onExit}
      right={
        <RoundTrack
          total={state.config.rounds}
          current={Math.min(state.round, state.config.rounds - 1)}
        />
      }
    >
      <div className="grid-2">
        <div className="stack">
          <div className="stage">
            <div className="row" style={{ justifyContent: 'space-around', alignItems: 'flex-end' }}>
              <Player
                name={player.name}
                species={player.species}
                mood={mood(true)}
                score={you}
                card={
                  showingLast && last
                    ? `${g.icons[last.player]} ${g.actions[0][last.player]}`
                    : '❔'
                }
                hop={showingLast ? state.history.length : undefined}
              />
              <span className="vs" aria-hidden="true">
                VS
              </span>
              <Player
                name={state.opponent.name}
                species={state.opponent.species}
                mood={mood(false)}
                score={them}
                card={
                  showingLast && last
                    ? `${g.icons[last.opponent]} ${g.actions[1][last.opponent]}`
                    : '❔'
                }
                hop={showingLast ? state.history.length : undefined}
              />
            </div>
            {state.phase === 'reveal' && last ? (
              <p
                className="stamp"
                role="status"
                style={{ textAlign: 'center', fontWeight: 800, margin: '12px 0 0' }}
              >
                You scored {last.payoff[0]}, {state.opponent.name} scored {last.payoff[1]}.
                {last.opponentPromise !== null && last.opponent !== last.opponentPromise
                  ? ` ${state.opponent.name} broke their promise!`
                  : ''}
              </p>
            ) : null}
          </div>

          {state.phase === 'choose' ? (
            <Panel title="Make your secret choice">
              <div className="choice-grid">
                {g.actions[0].map((a, i) => (
                  <button
                    key={a}
                    type="button"
                    className="choice"
                    onClick={() => dispatch({ type: 'choose', action: i })}
                  >
                    <span style={{ fontSize: 40 }} aria-hidden="true">
                      {g.icons[i]}
                    </span>
                    <span>{a}</span>
                  </button>
                ))}
              </div>
            </Panel>
          ) : null}

          {state.phase === 'reveal' ? (
            <Panel>
              <div className="row row--between">
                <span>Take a look at the matrix, then head into the chat.</span>
                <Button onClick={() => dispatch({ type: 'continue' })}>
                  {state.round + 1 >= state.config.rounds ? 'See the results' : 'Talk it over'}
                </Button>
              </div>
            </Panel>
          ) : null}

          {state.phase === 'talk' ? (
            <Panel title={`Chat with ${state.opponent.name}`}>
              <div className="row" style={{ marginBottom: 12 }}>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => dispatch({ type: 'say', message: 'promise' })}
                >
                  Promise to {g.actions[0][g.cooperate]!.toLowerCase()}
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => dispatch({ type: 'say', message: 'warn' })}
                >
                  Warn: I’ll {g.actions[0][g.defect]!.toLowerCase()}
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => dispatch({ type: 'say', message: 'apologize' })}
                >
                  Apologize
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() => dispatch({ type: 'say', message: 'silent' })}
                >
                  Say nothing
                </Button>
              </div>
              <div className="row row--between">
                <span className="small muted">
                  Whatever you say, you can still pick anything next round.
                </span>
                <Button onClick={() => dispatch({ type: 'next' })}>Next round</Button>
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="stack">
          <Panel title="Payoffs">
            <PayoffMatrix
              scenario={g}
              {...(showingLast && last ? { highlight: [last.player, last.opponent] as const } : {})}
            />
          </Panel>
          <Panel title="Table talk">
            <ChatLog
              lines={state.chat}
              you={player}
              speciesOf={(n) => (n === state.opponent.name ? state.opponent.species : undefined)}
            />
          </Panel>
          {state.history.length > 0 ? <HistoryStrip state={state} /> : null}
        </div>
      </div>
    </GameShell>
  );
}

function Player({
  name,
  species,
  mood,
  score,
  card,
  hop,
}: {
  name: string;
  species: nash.NashState['opponent']['species'];
  mood: Mood;
  score: number;
  card: string;
  hop: number | undefined;
}) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div className="card-flip">{card}</div>
      <Chibi
        species={species}
        mood={mood}
        size={104}
        {...(hop !== undefined ? { hopKey: hop } : { bob: true })}
      />
      <div style={{ fontWeight: 800 }}>{name}</div>
      <Chip tone="accent">{score} pts</Chip>
    </div>
  );
}

function HistoryStrip({ state }: { state: nash.NashState }) {
  const g = state.scenario;
  return (
    <Panel title="So far">
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Round</th>
              <th>You</th>
              <th>{state.opponent.name}</th>
              <th className="num">Points</th>
            </tr>
          </thead>
          <tbody>
            {state.history.map((r, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{g.icons[r.player]}</td>
                <td>
                  {g.icons[r.opponent]}
                  {r.opponentPromise !== null && r.opponentPromise !== r.opponent ? ' 🤥' : ''}
                </td>
                <td className="num">
                  {r.payoff[0]} / {r.payoff[1]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function NashResults({
  state,
  onReplay,
  onSetup,
}: {
  state: nash.NashState;
  onReplay: () => void;
  onSetup: () => void;
}) {
  const { player } = usePlayer();
  const g = state.scenario;
  const s = nash.summarizeNash(state);
  const persona = nash.PERSONALITIES[state.opponent.personality];
  const combined = s.playerTotal + s.opponentTotal;
  let you = 0;
  let them = 0;
  const cumulative = state.history.map((r, i) => {
    you += r.payoff[0];
    them += r.payoff[1];
    return { i: i + 1, you, them };
  });
  const dominantIdx = s.dominant.findIndex((d) => d === 'strict');
  return (
    <div className="stack">
      <div className="grid-2">
        <div className="stage" style={{ textAlign: 'center' }}>
          <div className="row" style={{ justifyContent: 'center', alignItems: 'flex-end' }}>
            <Chibi
              species={player.species}
              mood={s.playerTotal >= s.opponentTotal ? 'happy' : 'sad'}
              size={110}
              hopKey="end"
            />
            <Chibi
              species={state.opponent.species}
              mood={state.opponent.personality === 'sneaky' ? 'smug' : 'happy'}
              size={110}
            />
          </div>
          <h2
            className="stamp"
            style={{
              display: 'inline-block',
              background: '#fff',
              border: 'var(--line)',
              borderRadius: 14,
              padding: '6px 16px',
            }}
          >
            {state.opponent.name} was playing {persona.label}
          </h2>
          <p style={{ margin: '6px auto 0' }}>{persona.blurb}</p>
        </div>
        <Panel>
          <XYChart
            title="Running score"
            xLabel="Round"
            yLabel="Points"
            integerX
            xDomain={[0, state.history.length]}
            yDomain={[0, Math.max(10, you, them) * 1.1]}
            series={[
              {
                id: 'you',
                label: player.name,
                color: SERIES.blue,
                points: [{ x: 0, y: 0 }, ...cumulative.map((c) => ({ x: c.i, y: c.you }))],
              },
              {
                id: 'them',
                label: state.opponent.name,
                color: SERIES.pink,
                points: [{ x: 0, y: 0 }, ...cumulative.map((c) => ({ x: c.i, y: c.them }))],
              },
            ]}
            formatY={(y) => String(Math.round(y))}
          />
        </Panel>
      </div>

      <div className="stats">
        <Stat label="Your points" value={s.playerTotal} />
        <Stat label={`${state.opponent.name}'s points`} value={s.opponentTotal} />
        <Stat label="Combined" value={combined} hint={`Best possible: ${s.bestPossibleTotal}`} />
        <Stat label="You cooperated" value={pct(s.playerCooperationRate)} />
        <Stat
          label={`${state.opponent.name} kept promises`}
          value={
            s.opponentPromisesKept.made
              ? `${s.opponentPromisesKept.kept}/${s.opponentPromisesKept.made}`
              : 'None made'
          }
        />
      </div>

      <div className="grid-2">
        <Panel title="The solution">
          <PayoffMatrix scenario={g} showSolution />
        </Panel>
        <Lesson
          terms={[
            {
              term: 'Nash equilibrium',
              def: 'A pair of choices where neither player can do better by changing only their own move.',
            },
            {
              term: 'Dominant strategy',
              def:
                dominantIdx >= 0
                  ? `"${g.actions[0][dominantIdx]}" beats the alternative no matter what your rival does.`
                  : 'No move here is best regardless of the other player, so beliefs about your rival matter.',
            },
            {
              term: 'Social optimum',
              def: `The outcome with the highest combined score: ${s.optimum.total} points a round.`,
            },
            {
              term: 'Cheap talk',
              def: 'Promises that cost nothing to break. They only work when the game repeats and reputation matters.',
            },
          ]}
        >
          <p>{g.lesson}</p>
          <Callout>
            <span className="small">
              Over {state.history.length} rounds, landing on the equilibrium every time would give{' '}
              {s.equilibriumTotal} points combined. Cooperating every time would give{' '}
              {s.bestPossibleTotal}. You two made {combined}.
            </span>
          </Callout>
        </Lesson>
      </div>

      <div className="row">
        <Button size="big" onClick={onReplay}>
          Rematch
        </Button>
        <Button variant="secondary" onClick={onSetup}>
          Pick another showdown
        </Button>
      </div>
    </div>
  );
}
