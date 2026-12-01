import { useEffect, useMemo, useReducer, useState } from 'react';
import { commons } from '@/engine';
import { Chibi } from '@/ui/art/Chibi';
import { ResourceScene } from '@/ui/art/Scenes';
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
import { castOptions, newSeed, usePlayer } from '@/ui/lib/player';
import type { GameProps } from '../registry';

const ACCENT = '#7fe0c2';
const ACCENT_DEEP = '#1f9e7a';

interface Settings {
  theme: commons.Theme;
  agreement: boolean;
  quota: boolean;
  restock: boolean;
  roundsPerPhase: number;
}

export default function CommonsGame({ onExit, onFinish }: GameProps) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings>({
    theme: 'fishery',
    agreement: true,
    quota: true,
    restock: true,
    roundsPerPhase: 3,
  });
  const [gameKey, setGameKey] = useState(0);
  const t = commons.THEMES[draft.theme];

  if (!settings) {
    return (
      <GameShell accent={ACCENT} accentDeep={ACCENT_DEEP} title="The Commons" onExit={onExit}>
        <div className="grid-2">
          <div className="stage">
            <ResourceScene theme={draft.theme} stock={70} capacity={100} />
            <p style={{ margin: '12px 0 0' }}>
              Five neighbors share {t.place}. Every {t.unit} you take is a point for you. Whatever
              is left regrows, but only if enough is left.
            </p>
          </div>
          <Panel title="Teacher settings">
            <div className="stack">
              <Field label="Resource">
                <Segmented
                  label="Resource"
                  options={[
                    { value: 'fishery' as const, label: '🐟 Fishery' },
                    { value: 'forest' as const, label: '🌲 Forest' },
                  ]}
                  value={draft.theme}
                  onChange={(theme) => setDraft({ ...draft, theme })}
                />
              </Field>
              <Field label="Phases" hint="Every game starts with a free-for-all.">
                <div className="row">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={draft.agreement}
                      onChange={(e) => setDraft({ ...draft, agreement: e.target.checked })}
                    />
                    Handshake deal phase
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={draft.quota}
                      onChange={(e) => setDraft({ ...draft, quota: e.target.checked })}
                    />
                    Official quota phase
                  </label>
                </div>
              </Field>
              <Field label="Rounds per phase">
                <Stepper
                  label="Rounds per phase"
                  value={draft.roundsPerPhase}
                  min={2}
                  max={6}
                  onChange={(roundsPerPhase) => setDraft({ ...draft, roundsPerPhase })}
                />
              </Field>
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.restock}
                  onChange={(e) => setDraft({ ...draft, restock: e.target.checked })}
                />
                Refill the resource at the start of each phase (cleaner comparison)
              </label>
              <div>
                <Button size="big" onClick={() => setSettings(draft)}>
                  Head to {t.place}
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </GameShell>
    );
  }

  return (
    <CommonsPlay
      key={gameKey}
      settings={settings}
      onExit={onExit}
      onFinish={onFinish}
      onReplay={() => setGameKey((k) => k + 1)}
      onSetup={() => setSettings(null)}
    />
  );
}

type Dispatch = (a: commons.CommonsAction) => void;

function CommonsPlay({
  settings,
  onExit,
  onFinish,
  onReplay,
  onSetup,
}: GameProps & { settings: Settings; onReplay: () => void; onSetup: () => void }) {
  const { player } = usePlayer();
  const [state, dispatch] = useReducer(commons.commonsReducer, null, () =>
    commons.createCommonsGame({
      ...commons.DEFAULT_COMMONS_CONFIG,
      seed: newSeed(),
      theme: settings.theme,
      roundsPerPhase: settings.roundsPerPhase,
      restockEachPhase: settings.restock,
      phases: [
        'open',
        ...(settings.agreement ? (['agreement'] as const) : []),
        ...(settings.quota ? (['quota'] as const) : []),
      ],
      player: castOptions(player),
    }),
  );
  const finished = state.step === 'results';
  useEffect(() => {
    if (finished) onFinish(state.history.reduce((s, r) => s + r.catches[0]!, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const totalRounds = state.config.phases.length * state.config.roundsPerPhase;
  const roundIndex = state.phase * state.config.roundsPerPhase + state.roundInPhase;

  return (
    <GameShell
      accent={ACCENT}
      accentDeep={ACCENT_DEEP}
      title="The Commons"
      onExit={onExit}
      right={
        state.step !== 'results' ? <RoundTrack total={totalRounds} current={roundIndex} /> : null
      }
    >
      {state.step === 'results' ? (
        <CommonsResults state={state} onReplay={onReplay} onSetup={onSetup} />
      ) : (
        <Board state={state} dispatch={dispatch} />
      )}
    </GameShell>
  );
}

function Board({ state, dispatch }: { state: commons.CommonsState; dispatch: Dispatch }) {
  const { player } = usePlayer();
  const theme = commons.THEMES[state.config.theme];
  const rule = commons.currentRule(state);
  const limit = commons.activeLimit(state);
  const quota = rule === 'quota' ? commons.quotaFor(state.config) : null;
  const max = quota ?? state.config.maxTake;
  const [take, setTake] = useState(3);
  const [proposal, setProposal] = useState(
    Math.max(
      1,
      Math.round(commons.maxSustainableYield(state.config.resource) / state.config.groupSize),
    ),
  );
  const last = state.history[state.history.length - 1];
  const showOutcome = state.step === 'outcome' && last;
  const speciesOf = useMemo(() => {
    const m = new Map(state.group.map((h) => [h.name, h.species]));
    return (n: string) => m.get(n);
  }, [state.group]);
  const msy = commons.maxSustainableYield(state.config.resource);

  return (
    <div className="grid-2">
      <div className="stack">
        <div className="stage">
          <div className="row row--between" style={{ marginBottom: 8 }}>
            <Chip tone="accent">
              Phase {state.phase + 1}: {commons.RULES[rule].label}
            </Chip>
            <span style={{ fontWeight: 800 }}>
              {theme.emoji} {state.stock} {theme.units} in {theme.place}
            </span>
          </div>
          <ResourceScene
            theme={state.config.theme}
            stock={state.stock}
            capacity={state.config.resource.capacity}
          />
          <div className="row" style={{ justifyContent: 'space-around', marginTop: 8 }}>
            {state.group.map((h, i) => {
              const caught = showOutcome ? last.catches[i]! : null;
              const broke = showOutcome && last.limit !== null && last.catches[i]! > last.limit;
              return (
                <div key={h.id} style={{ textAlign: 'center' }}>
                  <Chibi
                    species={h.species}
                    size={64}
                    mood={
                      caught === null ? 'neutral' : broke ? 'smug' : caught === 0 ? 'sad' : 'happy'
                    }
                    {...(caught !== null && caught > 0 ? { holding: theme.emoji } : {})}
                    {...(showOutcome ? { hopKey: state.history.length } : { bob: true })}
                  />
                  <div className="small" style={{ fontWeight: 800 }}>
                    {h.isPlayer ? player.name : h.name}
                  </div>
                  {caught !== null ? (
                    <Chip tone={broke ? 'bad' : undefined}>
                      {caught} {broke ? '⚠️' : ''}
                    </Chip>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        {state.chat.length > 0 ? (
          <Panel title="Group chat">
            <ChatLog lines={state.chat} you={player} speciesOf={speciesOf} />
          </Panel>
        ) : null}
      </div>

      <div className="stack">
        {state.step === 'intro' ? (
          <Panel title={`Phase ${state.phase + 1}: ${commons.RULES[rule].label}`} tint>
            <p>{commons.RULES[rule].blurb}</p>
            {rule === 'quota' ? (
              <p>
                The ranger sets the limit at <strong>{commons.quotaFor(state.config)}</strong>{' '}
                {theme.units} per person per round.
              </p>
            ) : null}
            {state.phase > 0 && state.config.restockEachPhase ? (
              <p className="small muted">
                The {theme.place.toLowerCase()} has been refilled to {state.config.startStock} so
                you can compare fairly.
              </p>
            ) : null}
            <Button size="big" onClick={() => dispatch({ type: 'begin' })}>
              {rule === 'agreement' ? 'Start the meeting' : 'Start the phase'}
            </Button>
          </Panel>
        ) : null}

        {state.step === 'talk' ? (
          <Panel title="Group meeting">
            <p>
              Propose a limit everyone should stick to. At best, {theme.place} regrows about{' '}
              <strong>{msy}</strong> {theme.units} a round, which is{' '}
              <strong>{(msy / state.config.groupSize).toFixed(1)}</strong> each.
            </p>
            <div className="row">
              <Stepper
                label="Proposed limit per person"
                value={proposal}
                min={0}
                max={state.config.maxTake}
                onChange={setProposal}
              />
              <Button onClick={() => dispatch({ type: 'propose', limit: proposal })}>
                Propose limit
              </Button>
              <Button variant="ghost" onClick={() => dispatch({ type: 'skipTalk' })}>
                Skip the meeting
              </Button>
            </div>
          </Panel>
        ) : null}

        {state.step === 'decide' ? (
          <Panel title={`How many ${theme.units} will you take?`}>
            {limit !== null ? (
              <Callout>
                {rule === 'quota'
                  ? `Quota: ${limit} each, enforced by the ranger.`
                  : `The group agreed on ${limit} each. Nobody is checking…`}
              </Callout>
            ) : null}
            <div className="row" style={{ marginTop: 12 }}>
              <Stepper
                label={`${theme.units} to take`}
                value={Math.min(take, max)}
                min={0}
                max={max}
                onChange={setTake}
              />
              <Button
                size="big"
                onClick={() => dispatch({ type: 'harvest', amount: Math.min(take, max) })}
              >
                {state.config.theme === 'fishery' ? 'Cast your net' : 'Swing your axe'}
              </Button>
            </div>
            <p className="small muted" style={{ marginTop: 10, marginBottom: 0 }}>
              Everyone decides in secret at the same time. If the group asks for more than there is,
              it is shared out.
            </p>
          </Panel>
        ) : null}

        {state.step === 'outcome' && last ? (
          <Panel title="This round">
            <div className="stats">
              <Stat
                label="You took"
                value={last.catches[0]}
                hint={
                  last.requests[0] !== last.catches[0] ? `asked for ${last.requests[0]}` : undefined
                }
              />
              <Stat label="Group took" value={last.catches.reduce((a, b) => a + b, 0)} />
              <Stat
                label={`${theme.units} left after regrowth`}
                value={last.stockAfter}
                hint={`was ${last.stockBefore}`}
              />
            </div>
            <p style={{ marginTop: 12 }}>
              {last.stockAfter < last.stockBefore
                ? `${theme.place} is shrinking. Regrowth could not keep up with the catch.`
                : `${theme.place} held steady or grew. That catch was sustainable.`}
              {last.limit !== null && last.catches.some((c) => c > last.limit!)
                ? ' ⚠️ Someone took more than the limit.'
                : ''}
            </p>
            <Button onClick={() => dispatch({ type: 'continue' })}>Next</Button>
          </Panel>
        ) : null}

        <StockChart state={state} />
      </div>
    </div>
  );
}

function StockChart({ state }: { state: commons.CommonsState }) {
  const theme = commons.THEMES[state.config.theme];
  const pts = state.history.flatMap((r, i) =>
    (i === 0 || state.history[i - 1]!.phase !== r.phase ? [{ x: i, y: r.stockBefore }] : []).concat(
      [{ x: i + 1, y: r.stockAfter }],
    ),
  );
  const total = state.config.phases.length * state.config.roundsPerPhase;
  const msyStock = state.config.resource.capacity / 2;
  return (
    <Panel>
      <XYChart
        title={`${theme.label} stock over time`}
        xLabel="Round"
        yLabel={theme.units}
        integerX
        xDomain={[0, total]}
        yDomain={[0, state.config.resource.capacity]}
        refs={[
          { axis: 'y', value: msyStock, label: 'Fastest regrowth', color: SERIES.mint },
          {
            axis: 'y',
            value: state.config.resource.capacity * state.config.resource.collapseShare,
            label: 'Collapse zone',
            color: SERIES.pink,
          },
        ]}
        bands={state.config.phases.map((_, p) => ({
          axis: 'x' as const,
          from: p * state.config.roundsPerPhase,
          to: (p + 1) * state.config.roundsPerPhase,
          color: p % 2 ? 'rgba(127,224,194,0.14)' : 'rgba(255,255,255,0)',
          label: commons.RULES[state.config.phases[p]!].label,
        }))}
        series={[
          {
            id: 'stock',
            label: 'Stock',
            color: SERIES.blue,
            points: pts.length ? pts : [{ x: 0, y: state.stock }],
          },
        ]}
        height={240}
      />
    </Panel>
  );
}

function CommonsResults({
  state,
  onReplay,
  onSetup,
}: {
  state: commons.CommonsState;
  onReplay: () => void;
  onSetup: () => void;
}) {
  const { player } = usePlayer();
  const theme = commons.THEMES[state.config.theme];
  const phases = commons.summarizeCommons(state);
  const best = phases.reduce((a, b) => (b.groupWelfare > a.groupWelfare ? b : a), phases[0]!);
  return (
    <div className="stack">
      <div className="grid-2">
        <div className="stage">
          <ResourceScene
            theme={state.config.theme}
            stock={state.stock}
            capacity={state.config.resource.capacity}
          />
          <h2
            className="stamp"
            style={{
              display: 'inline-block',
              background: '#fff',
              border: 'var(--line)',
              borderRadius: 14,
              padding: '6px 16px',
              marginTop: 12,
            }}
          >
            {commons.RULES[best.rule].label} left everyone best off
          </h2>
          <p style={{ margin: 0 }}>
            Group welfare counts every {theme.unit} caught plus what was left for the future.
          </p>
        </div>
        <StockChart state={state} />
      </div>

      <Panel title="Phase by phase">
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Phase</th>
                <th className="num">You caught</th>
                <th className="num">Group caught</th>
                <th className="num">Left at the end</th>
                <th className="num">Group welfare</th>
                <th>Broke the limit</th>
              </tr>
            </thead>
            <tbody>
              {phases.map((p) => (
                <tr key={p.phase} className={p === best ? 'is-you' : ''}>
                  <td>{commons.RULES[p.rule].label}</td>
                  <td className="num">{p.playerCatch}</td>
                  <td className="num">{p.groupCatch}</td>
                  <td className="num">
                    {p.endStock} / {p.startStock}
                  </td>
                  <td className="num">{p.groupWelfare}</td>
                  <td>
                    {p.rule === 'open'
                      ? 'No limit'
                      : p.limitBreakers.length === 0
                        ? 'Nobody'
                        : p.limitBreakers
                            .map((id) =>
                              id === 'p0'
                                ? player.name
                                : state.group.find((h) => h.id === id)?.name,
                            )
                            .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid-2">
        <Panel title="Who was who">
          <ul className="who">
            {state.group
              .filter((h) => !h.isPlayer)
              .map((h) => (
                <li key={h.id}>
                  <Chibi
                    species={h.species}
                    size={48}
                    mood={
                      h.personality === 'steward'
                        ? 'happy'
                        : h.personality === 'freeRider'
                          ? 'smug'
                          : 'neutral'
                    }
                  />
                  <span>
                    <strong>{h.name}</strong>:{' '}
                    {h.personality ? commons.PERSONALITIES[h.personality] : ''}
                  </span>
                </li>
              ))}
          </ul>
        </Panel>
        <Lesson
          terms={[
            {
              term: 'Common resource',
              def: 'Nobody can be stopped from using it (non-excludable), and what one person takes, others cannot (rival).',
            },
            {
              term: 'Tragedy of the commons',
              def: 'Each person gains the full value of what they take but shares the cost of depletion, so the group overuses it.',
            },
            {
              term: 'Free riding',
              def: 'Enjoying a group deal while quietly breaking it. Unenforced agreements invite it.',
            },
            {
              term: 'Collective action',
              def: 'Talking, trust and especially enforced rules (quotas, permits) can line up private and group interests.',
            },
            {
              term: 'Externality',
              def: `Every extra ${theme.unit} you take lowers future catches for everyone else.`,
            },
          ]}
        />
      </div>

      <div className="row">
        <Button size="big" onClick={onReplay}>
          Play again
        </Button>
        <Button variant="secondary" onClick={onSetup}>
          Change settings
        </Button>
      </div>
    </div>
  );
}
