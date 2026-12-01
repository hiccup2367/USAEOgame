import { useEffect, useReducer, useState } from 'react';
import { factory } from '@/engine';
import { Chibi } from '@/ui/art/Chibi';
import { FactoryTown } from '@/ui/art/Scenes';
import { XYChart } from '@/ui/charts/XYChart';
import { SERIES } from '@/ui/charts/scale';
import {
  Button,
  Callout,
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
import { fmt } from '@/ui/lib/format';
import { castOptions, newSeed, usePlayer } from '@/ui/lib/player';
import type { GameProps } from '../registry';

const ACCENT = '#ff8fb8';
const ACCENT_DEEP = '#e5508c';
const P = factory.DEFAULT_FACTORY_PARAMS;

interface Settings {
  rounds: number;
  tax: boolean;
  taxFrom: number;
  taxRate: 'pigouvian' | number;
  techFrom: number;
}

const money = (n: number) => `$${fmt(n, Number.isInteger(n) ? 0 : 1)}`;

export default function FactoryGame({ onExit, onFinish }: GameProps) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings>({
    rounds: 9,
    tax: true,
    taxFrom: 6,
    taxRate: 'pigouvian',
    techFrom: 3,
  });
  const [gameKey, setGameKey] = useState(0);

  if (!settings) {
    return (
      <GameShell accent={ACCENT} accentDeep={ACCENT_DEEP} title="The Factory" onExit={onExit}>
        <div className="grid-2">
          <div className="stage">
            <FactoryTown
              smog={0.35}
              factories={Array.from({ length: 5 }, (_, i) => ({
                name: `f${i}`,
                pollution: 4 + i,
                tech: 0,
                isPlayer: i === 0,
              }))}
            />
            <p style={{ margin: '12px 0 0' }}>
              You own a plushie factory. Each plushie sells for {money(P.price)}. Each one also
              puffs out smoke that everyone in town breathes.
            </p>
          </div>
          <Panel title="Teacher settings">
            <div className="stack">
              <Field label="Rounds">
                <Stepper
                  label="Rounds"
                  value={draft.rounds}
                  min={4}
                  max={12}
                  onChange={(rounds) =>
                    setDraft({
                      ...draft,
                      rounds,
                      taxFrom: Math.min(draft.taxFrom, rounds),
                      techFrom: Math.min(draft.techFrom, rounds),
                    })
                  }
                />
              </Field>
              <Field label="Clean tech available from round">
                <Stepper
                  label="Clean tech from round"
                  value={draft.techFrom}
                  min={1}
                  max={draft.rounds}
                  onChange={(techFrom) => setDraft({ ...draft, techFrom })}
                />
              </Field>
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.tax}
                  onChange={(e) => setDraft({ ...draft, tax: e.target.checked })}
                />
                Introduce a pollution tax
              </label>
              {draft.tax ? (
                <>
                  <Field label="Tax starts in round">
                    <Stepper
                      label="Tax starts in round"
                      value={draft.taxFrom}
                      min={2}
                      max={draft.rounds}
                      onChange={(taxFrom) => setDraft({ ...draft, taxFrom })}
                    />
                  </Field>
                  <Field
                    label="Tax per unit of smoke"
                    hint={`Pigouvian = the true damage, ${money(P.damagePerPollution)} per unit.`}
                  >
                    <Segmented
                      label="Tax rate"
                      options={[
                        { value: 'pigouvian' as const, label: 'Pigouvian' },
                        { value: 3, label: '$3 (too low)' },
                        { value: 10, label: '$10 (too high)' },
                      ]}
                      value={draft.taxRate}
                      onChange={(taxRate) => setDraft({ ...draft, taxRate })}
                    />
                  </Field>
                </>
              ) : null}
              <div>
                <Button size="big" onClick={() => setSettings(draft)}>
                  Fire up the factory
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </GameShell>
    );
  }
  return (
    <FactoryPlay
      key={gameKey}
      settings={settings}
      onExit={onExit}
      onFinish={onFinish}
      onReplay={() => setGameKey((k) => k + 1)}
      onSetup={() => setSettings(null)}
    />
  );
}

type Dispatch = (a: factory.FactoryAction) => void;

function FactoryPlay({
  settings,
  onExit,
  onFinish,
  onReplay,
  onSetup,
}: GameProps & { settings: Settings; onReplay: () => void; onSetup: () => void }) {
  const { player } = usePlayer();
  const [state, dispatch] = useReducer(factory.factoryReducer, null, () =>
    factory.createFactoryGame({
      ...factory.DEFAULT_FACTORY_CONFIG,
      seed: newSeed(),
      rounds: settings.rounds,
      techFromRound: settings.techFrom - 1,
      taxFromRound: settings.tax ? settings.taxFrom - 1 : null,
      taxRate: settings.taxRate,
      player: castOptions(player),
    }),
  );
  const finished = state.step === 'results';
  useEffect(() => {
    if (finished) onFinish(Math.round(factory.summarizeFactory(state).playerProfit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  return (
    <GameShell
      accent={ACCENT}
      accentDeep={ACCENT_DEEP}
      title="The Factory"
      onExit={onExit}
      right={
        state.step !== 'results' ? (
          <RoundTrack total={state.config.rounds} current={state.round} />
        ) : null
      }
    >
      {state.step === 'results' ? (
        <FactoryResults state={state} onReplay={onReplay} onSetup={onSetup} />
      ) : (
        <Floor state={state} dispatch={dispatch} />
      )}
    </GameShell>
  );
}

function smogOf(state: factory.FactoryState): number {
  const last = state.history[state.history.length - 1];
  if (!last) return 0.1;
  return last.totalPollution / (state.config.firms * P.maxOutput * 0.75);
}

function Floor({ state, dispatch }: { state: factory.FactoryState; dispatch: Dispatch }) {
  const { player } = usePlayer();
  const me = state.factories[0]!;
  const q = state.plannedOutput;
  const tax = factory.taxRateFor(state.config, state.round);
  const techOpen = factory.techAvailable(state.config, state.round);
  const upgradeCost = factory.nextUpgradeCost(P, me.tech);
  const last = state.history[state.history.length - 1];
  const showingReport = state.step === 'report' && last;
  const poll = factory.pollution(P, q, me.tech);
  const revenue = P.price * q;
  const cost = factory.productionCost(P, q, me.tech);
  const taxBill = tax * poll;
  const profitNow = revenue - cost - taxBill;
  const damage = P.damagePerPollution * poll;
  const taxJustStarted = state.config.taxFromRound === state.round && state.step === 'decide';
  const techJustOpened = state.config.techFromRound === state.round && state.step === 'decide';

  const sprites = state.factories.map((f, i) => ({
    name: f.id,
    pollution: last ? last.firms[i]!.pollution : 3,
    tech: f.tech,
    isPlayer: f.isPlayer,
  }));

  return (
    <div className="grid-2">
      <div className="stack">
        <div className="stage">
          <FactoryTown factories={sprites} smog={smogOf(state)} />
          <div className="row" style={{ justifyContent: 'space-around', marginTop: 10 }}>
            {state.factories.map((f, i) => (
              <div key={f.id} style={{ textAlign: 'center' }}>
                <Chibi
                  species={f.species}
                  size={54}
                  mood={
                    smogOf(state) > 0.7
                      ? 'worried'
                      : last && last.firms[i]!.profit > 40
                        ? 'happy'
                        : 'neutral'
                  }
                  {...(showingReport ? { hopKey: state.history.length } : {})}
                />
                <div className="small" style={{ fontWeight: 800 }}>
                  {f.isPlayer ? player.name : f.name}
                </div>
              </div>
            ))}
          </div>
        </div>

        {showingReport ? (
          <Panel title={`Round ${state.round + 1} report`}>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Factory</th>
                    <th className="num">Plushies</th>
                    <th>Tech</th>
                    <th className="num">Smoke</th>
                    <th className="num">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {last.firms.map((r, i) => (
                    <tr key={i} className={i === 0 ? 'is-you' : ''}>
                      <td>{i === 0 ? player.name : state.factories[i]!.name}</td>
                      <td className="num">{r.output}</td>
                      <td>{['Dirty', 'Cleaner 🌱', 'Clean 🌳'][r.tech]}</td>
                      <td className="num">{fmt(r.pollution, 1)}</td>
                      <td className="num">{money(r.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="stats" style={{ marginTop: 12 }}>
              <Stat label="Town smoke" value={fmt(last.totalPollution, 1)} />
              <Stat
                label="Health and cleanup cost to the town"
                value={money(last.damage)}
                hint={`${money(last.damage / state.config.firms)} for each household`}
              />
              <Stat
                label="Town welfare"
                value={money(last.welfare)}
                hint="All profits + tax − damage"
              />
            </div>
            <div style={{ marginTop: 12 }}>
              <Button onClick={() => dispatch({ type: 'continue' })}>
                {state.round + 1 >= state.config.rounds ? 'See the results' : 'Next round'}
              </Button>
            </div>
          </Panel>
        ) : null}
      </div>

      <div className="stack">
        {taxJustStarted ? (
          <div className="newsflash stamp" role="status">
            <span className="small" style={{ fontWeight: 800 }}>
              Town hall announcement
            </span>
            <h2 style={{ margin: '4px 0 0' }}>
              From today, every unit of smoke costs {money(tax)} in tax.
            </h2>
          </div>
        ) : null}
        {techJustOpened ? (
          <Callout>
            🌱 Clean tech is now for sale. It cuts smoke but makes each plushie a little more
            expensive.
          </Callout>
        ) : null}

        <Panel title="Your factory">
          <div className="row" style={{ marginBottom: 10 }}>
            <Chip tone="accent">Cash {money(me.cash)}</Chip>
            <Chip>{['Dirty tech', 'Cleaner tech 🌱', 'Clean tech 🌳'][me.tech]}</Chip>
            {tax > 0 ? <Chip tone="bad">Tax {money(tax)} per smoke</Chip> : null}
          </div>
          <Field label="Plushies to make this round">
            <div className="row">
              <Stepper
                label="Plushies"
                value={q}
                min={0}
                max={P.maxOutput}
                onChange={(v) => dispatch({ type: 'setOutput', output: v })}
                disabled={state.step !== 'decide'}
              />
            </div>
          </Field>
          <div className="ledger">
            <div>
              <span>Sales</span>
              <strong>{money(revenue)}</strong>
            </div>
            <div>
              <span>Making them</span>
              <strong>−{money(cost)}</strong>
            </div>
            {tax > 0 ? (
              <div>
                <span>Pollution tax</span>
                <strong>−{money(taxBill)}</strong>
              </div>
            ) : null}
            <div className="ledger__total">
              <span>Your profit</span>
              <strong>{money(profitNow)}</strong>
            </div>
          </div>
          <p className="small muted">
            This makes {fmt(poll, 1)} units of smoke, which costs the town {money(damage)} in health
            and cleanup. You only pay for it{' '}
            {tax > 0 ? 'through the tax' : 'as one household out of five'}.
          </p>
          {techOpen && upgradeCost !== null ? (
            <div className="upgrade">
              <div>
                <strong>Upgrade to {me.tech === 0 ? 'cleaner 🌱' : 'clean 🌳'} tech</strong>
                <div className="small">
                  One-time {money(upgradeCost)}. Smoke per plushie {P.emission[me.tech]} →{' '}
                  {P.emission[(me.tech + 1) as 1 | 2]}. Cost per plushie +
                  {money(P.techMarginalCost[(me.tech + 1) as 1 | 2] - P.techMarginalCost[me.tech])}.
                </div>
              </div>
              <Button
                variant="secondary"
                size="small"
                disabled={state.step !== 'decide' || me.cash < upgradeCost}
                onClick={() => dispatch({ type: 'upgrade' })}
              >
                {me.cash < upgradeCost ? 'Not enough cash' : 'Buy upgrade'}
              </Button>
            </div>
          ) : null}
          <div style={{ marginTop: 14 }}>
            <Button
              size="big"
              disabled={state.step !== 'decide'}
              onClick={() => dispatch({ type: 'produce' })}
            >
              Run the factory
            </Button>
          </div>
        </Panel>

        {state.history.length > 0 ? <PollutionChart state={state} /> : null}
      </div>
    </div>
  );
}

function PollutionChart({ state }: { state: factory.FactoryState }) {
  const taxFrom = state.config.taxFromRound;
  return (
    <Panel>
      <XYChart
        title="Town smoke each round"
        xLabel="Round"
        yLabel="Smoke"
        integerX
        xDomain={[0.4, state.config.rounds + 0.6]}
        yDomain={[0, state.config.firms * P.maxOutput * 0.85]}
        series={[
          {
            id: 'smoke',
            label: 'Smoke',
            color: SERIES.grape,
            kind: 'bars',
            points: state.history.map((r) => ({ x: r.round + 1, y: r.totalPollution })),
          },
        ]}
        {...(taxFrom !== null
          ? {
              bands: [
                {
                  axis: 'x' as const,
                  from: taxFrom + 0.5,
                  to: state.config.rounds + 0.6,
                  color: 'rgba(255,143,184,0.16)',
                  label: 'Tax in force',
                },
              ],
            }
          : {})}
        formatY={(y) => fmt(y, 0)}
        height={220}
      />
    </Panel>
  );
}

function ExternalityDiagram({ tax }: { tax: number }) {
  const qs = Array.from({ length: P.maxOutput + 1 }, (_, q) => q);
  const priv = factory.privateOptimum(P, 0);
  const soc = factory.socialOptimum(P, 0);
  return (
    <XYChart
      title="Why the market overproduces (one dirty factory)"
      xLabel="Plushies"
      yLabel="$ per plushie"
      integerX
      xDomain={[0, P.maxOutput]}
      yDomain={[0, 40]}
      series={[
        {
          id: 'price',
          label: 'Price (benefit)',
          color: SERIES.gold,
          points: qs.map((q) => ({ x: q, y: P.price })),
        },
        {
          id: 'mpc',
          label: 'Private cost of one more',
          color: SERIES.blue,
          points: qs.map((q) => ({ x: q, y: factory.marginalPrivateCost(P, q, 0) })),
        },
        {
          id: 'msc',
          label: 'Social cost of one more',
          color: SERIES.pink,
          points: qs.map((q) => ({
            x: q,
            y: factory.marginalPrivateCost(P, q, 0) + factory.marginalDamage(P, 0),
          })),
        },
        ...(tax > 0 && tax !== P.damagePerPollution
          ? [
              {
                id: 'taxed',
                label: 'Private cost with your tax',
                color: SERIES.grape,
                dashed: true,
                points: qs.map((q) => ({ x: q, y: factory.marginalPrivateCost(P, q, 0) + tax })),
              },
            ]
          : []),
      ]}
      refs={[
        { axis: 'x', value: priv, label: `Market: ${priv}`, color: SERIES.blue },
        { axis: 'x', value: soc, label: `Best for town: ${soc}`, color: SERIES.pink },
      ]}
      formatY={(y) => `$${fmt(y)}`}
    />
  );
}

function FactoryResults({
  state,
  onReplay,
  onSetup,
}: {
  state: factory.FactoryState;
  onReplay: () => void;
  onSetup: () => void;
}) {
  const { player } = usePlayer();
  const s = factory.summarizeFactory(state);
  const tax =
    state.config.taxFromRound === null
      ? 0
      : factory.taxRateFor(state.config, state.config.taxFromRound);
  const rows = state.factories.map((f, i) => ({
    f,
    profit: state.history.reduce((a, r) => a + r.firms[i]!.profit, 0),
    smoke: state.history.reduce((a, r) => a + r.firms[i]!.pollution, 0),
  }));
  const welfarePts = state.history.map((r) => ({ x: r.round + 1, y: r.welfare }));
  const perRoundMarket = s.marketBenchmark / Math.max(1, state.history.length);
  const perRoundSocial = s.socialBenchmark / Math.max(1, state.history.length);
  const taxed = state.config.taxFromRound !== null;
  return (
    <div className="stack">
      <div className="grid-2">
        <div className="stage">
          <FactoryTown
            factories={state.factories.map((f, i) => ({
              name: f.id,
              pollution: state.history[state.history.length - 1]!.firms[i]!.pollution,
              tech: f.tech,
              isPlayer: f.isPlayer,
            }))}
            smog={smogOf(state)}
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
            {taxed && s.pollutionWithTax < s.pollutionBeforeTax
              ? `The tax cut smoke by ${Math.round((1 - s.pollutionWithTax / s.pollutionBeforeTax) * 100)}%`
              : `Your profit: ${money(s.playerProfit)}`}
          </h2>
        </div>
        <Panel>
          <XYChart
            title="Town welfare each round"
            xLabel="Round"
            yLabel="Welfare ($)"
            integerX
            xDomain={[1, Math.max(2, state.history.length)]}
            yDomain={[
              Math.min(0, ...welfarePts.map((p) => p.y)) - 10,
              Math.max(perRoundSocial, ...welfarePts.map((p) => p.y)) * 1.15,
            ]}
            series={[{ id: 'w', label: 'Your town', color: SERIES.blue, points: welfarePts }]}
            refs={[
              {
                axis: 'y',
                value: perRoundSocial,
                label: 'Best possible (dirty tech)',
                color: SERIES.mint,
              },
              {
                axis: 'y',
                value: perRoundMarket,
                label: 'Free market, no rules',
                color: SERIES.pink,
              },
            ]}
            formatY={(y) => `$${fmt(y)}`}
          />
        </Panel>
      </div>

      <div className="stats">
        <Stat label="Your total profit" value={money(s.playerProfit)} />
        <Stat label="All factory profits" value={money(s.totalProfit)} />
        <Stat label="Damage to the town" value={money(s.totalDamage)} />
        <Stat
          label="Town welfare"
          value={money(s.totalWelfare)}
          hint={`Free market would give ${money(s.marketBenchmark)}`}
        />
        {taxed ? (
          <Stat
            label="Smoke per round"
            value={`${fmt(s.pollutionBeforeTax, 1)} → ${fmt(s.pollutionWithTax, 1)}`}
            hint="before tax → with tax"
          />
        ) : null}
      </div>

      <div className="grid-2">
        <Panel>
          <ExternalityDiagram tax={tax} />
        </Panel>
        <Panel title="The factory owners">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Owner</th>
                  <th className="num">Profit</th>
                  <th className="num">Smoke made</th>
                  <th>Style</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ f, profit, smoke }) => (
                  <tr key={f.id} className={f.isPlayer ? 'is-you' : ''}>
                    <td>{f.isPlayer ? player.name : f.name}</td>
                    <td className="num">{money(profit)}</td>
                    <td className="num">{fmt(smoke, 1)}</td>
                    <td className="small">
                      {f.personality ? factory.PERSONALITIES[f.personality] : 'You'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Lesson
        terms={[
          {
            term: 'Private cost',
            def: 'What the owner pays to make a plushie: materials and labor.',
          },
          {
            term: 'External cost',
            def: `Harm that lands on others. Here, ${money(P.damagePerPollution)} per unit of smoke.`,
          },
          {
            term: 'Social cost',
            def: 'Private cost plus external cost. The market ignores the second part.',
          },
          {
            term: 'Market failure',
            def: `Each factory makes ${factory.privateOptimum(P, 0)} when the town is best off at ${factory.socialOptimum(P, 0)}. Too much is made.`,
          },
          {
            term: 'Pigouvian tax',
            def: `A tax equal to the external cost (${money(factory.pigouvianTax(P))} per smoke) makes owners face the full social cost, so the selfish choice becomes the right one. It also makes clean tech pay for itself.`,
          },
        ]}
      >
        {taxed && tax !== P.damagePerPollution ? (
          <Callout>
            This game used a {money(tax)} tax. It was{' '}
            {tax < P.damagePerPollution ? 'below' : 'above'} the true damage of{' '}
            {money(P.damagePerPollution)}, so it{' '}
            {tax < P.damagePerPollution
              ? 'left too much smoke'
              : 'cut output more than the town needed'}
            .
          </Callout>
        ) : null}
      </Lesson>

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
