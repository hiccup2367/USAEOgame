import { useEffect, useMemo, useReducer, useState } from 'react';
import { trade } from '@/engine';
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
import { fmt, pct, signed } from '@/ui/lib/format';
import { castOptions, newSeed, usePlayer } from '@/ui/lib/player';
import type { GameProps } from '../registry';

const ACCENT = '#8fb8ff';
const ACCENT_DEEP = '#3e7fe6';

type Goods = 'random' | `${string}+${string}`;

const PAIRS: readonly { value: Goods; label: string }[] = [
  { value: 'random', label: '🎲 Surprise me' },
  { value: 'apples+oranges', label: '🍎 + 🍊' },
  { value: 'bread+cheese', label: '🍞 + 🧀' },
  { value: 'honey+scarves', label: '🍯 + 🧣' },
  { value: 'rice+teddies', label: '🍚 + 🧸' },
];

export default function TradeGame({ onExit, onFinish }: GameProps) {
  const { player } = usePlayer();
  const [settings, setSettings] = useState<{ goods: Goods; workers: number } | null>(null);
  const [draft, setDraft] = useState<{ goods: Goods; workers: number }>({
    goods: 'random',
    workers: 10,
  });
  const [gameKey, setGameKey] = useState(0);

  if (!settings) {
    return (
      <GameShell accent={ACCENT} accentDeep={ACCENT_DEEP} title="Trade Wars" onExit={onExit}>
        <div className="grid-2">
          <div
            className="stage"
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: 8,
              alignItems: 'flex-end',
              minHeight: 260,
            }}
          >
            {(['bunny', 'cat', 'bear', 'frog'] as const).map((s, i) => (
              <Chibi
                key={s}
                species={i === 0 ? player.species : s === player.species ? 'bunny' : s}
                mood="happy"
                size={96}
                bob
                holding={['🍎', '🍊', '🍞', '🧀'][i]}
              />
            ))}
          </div>
          <Panel title="How it works">
            <p>
              You run one of four tiny countries. Each country has the same number of workers, but
              they are better at making some things than others.
            </p>
            <ol style={{ paddingLeft: 20, marginTop: 0 }}>
              <li>Split your workers between two goods.</li>
              <li>Trade once with each of the other three countries.</li>
              <li>See whether trade let you live beyond what you could make alone.</li>
            </ol>
            <div className="stack">
              <Field label="Goods">
                <Segmented
                  label="Goods"
                  options={PAIRS}
                  value={draft.goods}
                  onChange={(goods) => setDraft({ ...draft, goods })}
                />
              </Field>
              <Field label="Workers per country">
                <Stepper
                  label="Workers per country"
                  value={draft.workers}
                  min={4}
                  max={16}
                  onChange={(workers) => setDraft({ ...draft, workers })}
                />
              </Field>
              <div>
                <Button size="big" onClick={() => setSettings(draft)}>
                  Found my country
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </GameShell>
    );
  }

  return (
    <TradePlay
      key={gameKey}
      settings={settings}
      onExit={onExit}
      onFinish={onFinish}
      onReplay={() => setGameKey((k) => k + 1)}
      onSetup={() => setSettings(null)}
    />
  );
}

function TradePlay({
  settings,
  onExit,
  onFinish,
  onReplay,
  onSetup,
}: GameProps & {
  settings: { goods: Goods; workers: number };
  onReplay: () => void;
  onSetup: () => void;
}) {
  const { player } = usePlayer();
  const [state, dispatch] = useReducer(trade.tradeReducer, null, () =>
    trade.createTradeGame({
      ...trade.DEFAULT_TRADE_CONFIG,
      seed: newSeed(),
      workers: settings.workers,
      player: castOptions(player),
      ...(settings.goods === 'random'
        ? {}
        : { goods: settings.goods.split('+') as [string, string] }),
    }),
  );

  const finished = state.phase === 'results';
  useEffect(() => {
    if (finished) onFinish(Math.round(trade.summarizeTrade(state).outcomes[0]!.gain * 100));
    // Record once when the game reaches results.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const right =
    state.phase === 'trade' ? (
      <RoundTrack total={trade.TRADE_ROUNDS} current={state.round} label="Trade round" />
    ) : null;

  return (
    <GameShell
      accent={ACCENT}
      accentDeep={ACCENT_DEEP}
      title="Trade Wars"
      onExit={onExit}
      right={right}
    >
      {state.phase === 'produce' ? <ProducePhase state={state} dispatch={dispatch} /> : null}
      {state.phase === 'trade' ? <TradePhase state={state} dispatch={dispatch} /> : null}
      {state.phase === 'results' ? (
        <Results state={state} onReplay={onReplay} onSetup={onSetup} />
      ) : null}
    </GameShell>
  );
}

type Dispatch = (a: trade.TradeAction) => void;

const unitsOf = (g: trade.Good, n: number) => `${fmt(n)} ${g.emoji}`;

// ---------------------------------------------------------------- produce

function ProductivityTable({ state, reveal }: { state: trade.TradeState; reveal: boolean }) {
  const [g0, g1] = state.goods;
  const sum = trade.summarizeTrade(state);
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>Country</th>
            <th className="num">{g0.emoji} per worker</th>
            <th className="num">{g1.emoji} per worker</th>
            <th className="num">Cost of 1 {g0.emoji}</th>
            <th className="num">Cost of 1 {g1.emoji}</th>
          </tr>
        </thead>
        <tbody>
          {state.countries.map((c, i) => (
            <tr key={c.id} className={c.isPlayer ? 'is-you' : ''}>
              <td>
                {c.flag} {c.name} {c.isPlayer ? '(you)' : ''}
              </td>
              <td className="num">
                {c.productivity[0]} {reveal && sum.absolute[0].includes(i) ? '⭐' : ''}
              </td>
              <td className="num">
                {c.productivity[1]} {reveal && sum.absolute[1].includes(i) ? '⭐' : ''}
              </td>
              <td className="num">
                {trade.opportunityCost(c, 0).toFixed(2)} {g1.emoji}{' '}
                {reveal && sum.comparative[0].includes(i) ? '💎' : ''}
              </td>
              <td className="num">
                {trade.opportunityCost(c, 1).toFixed(2)} {g0.emoji}{' '}
                {reveal && sum.comparative[1].includes(i) ? '💎' : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {reveal ? (
        <p className="small muted" style={{ marginTop: 8 }}>
          ⭐ absolute advantage (makes the most per worker). 💎 comparative advantage (gives up the
          least to make it).
        </p>
      ) : null}
    </div>
  );
}

function AdvantageQuiz({ state }: { state: trade.TradeState }) {
  const [g0] = state.goods;
  const sum = trade.summarizeTrade(state);
  const me = state.countries[0]!;
  const myGood = sum.comparative[0].includes(0)
    ? 0
    : sum.comparative[1].includes(0)
      ? 1
      : trade.opportunityCost(me, 0) <= 1
        ? 0
        : 1;
  const [absPick, setAbsPick] = useState<number | null>(null);
  const [specPick, setSpecPick] = useState<number | null>(null);
  const absRight = absPick !== null && sum.absolute[0].includes(absPick);
  return (
    <Panel title="Check your thinking" tint>
      <Field label={`Who has the absolute advantage in ${g0.name.toLowerCase()}?`}>
        <Segmented
          label="Absolute advantage"
          options={state.countries.map((c) => ({ value: c.id, label: `${c.flag} ${c.name}` }))}
          value={absPick ?? -1}
          onChange={setAbsPick}
        />
      </Field>
      {absPick !== null ? (
        <p className="small" role="status" style={{ marginTop: 6 }}>
          {absRight
            ? `Yes! ${state.countries[absPick]!.name} makes the most ${g0.name.toLowerCase()} per worker.`
            : 'Not quite. Absolute advantage means making the most per worker. Look at the first column.'}
        </p>
      ) : null}
      <div style={{ height: 12 }} />
      <Field label="Which good do you give up less to make, compared with your neighbors?">
        <Segmented
          label="Specialize in"
          options={state.goods.map((g, i) => ({ value: i, label: `${g.emoji} ${g.name}` }))}
          value={specPick ?? -1}
          onChange={setSpecPick}
        />
      </Field>
      {specPick !== null ? (
        <p className="small" role="status" style={{ marginTop: 6 }}>
          {specPick === myGood
            ? `Right. Your opportunity cost of ${state.goods[myGood].name.toLowerCase()} is low compared with others, so that is your comparative advantage.`
            : `Compare the cost columns: your cost of ${state.goods[myGood].name.toLowerCase()} is lower relative to your neighbors.`}
        </p>
      ) : null}
    </Panel>
  );
}

function PpfChart({
  state,
  points,
}: {
  state: trade.TradeState;
  points: { label: string; color: string; at: trade.Bundle }[];
}) {
  const me = state.countries[0]!;
  const [m0, m1] = trade.maxOutput(me);
  const [g0, g1] = state.goods;
  const xMax = Math.max(m0, ...points.map((p) => p.at[0])) * 1.12 || 1;
  const yMax = Math.max(m1, ...points.map((p) => p.at[1])) * 1.12 || 1;
  return (
    <XYChart
      title="Your production possibilities frontier"
      xLabel={`${g0.name} ${g0.emoji}`}
      yLabel={`${g1.name} ${g1.emoji}`}
      xDomain={[0, Math.ceil(xMax)]}
      yDomain={[0, Math.ceil(yMax)]}
      height={260}
      series={[
        {
          id: 'ppf',
          label: 'What you can make alone',
          color: '#5d5683',
          points: [
            { x: 0, y: m1 },
            { x: m0, y: 0 },
          ],
          dashed: true,
        },
        ...points.map((p, i) => ({
          id: `p${i}`,
          label: p.label,
          color: p.color,
          kind: 'dots' as const,
          points: [{ x: p.at[0], y: p.at[1] }],
        })),
      ]}
    />
  );
}

function ProducePhase({ state, dispatch }: { state: trade.TradeState; dispatch: Dispatch }) {
  const me = state.countries[0]!;
  const [g0, g1] = state.goods;
  const onFirst = state.allocation[0]!;
  const bundle = trade.produce(me, onFirst);
  const autarky = trade.autarkyAllocation(me);
  return (
    <div className="stack">
      <div className="grid-2">
        <div className="stack">
          <div className="stage" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Chibi
              species={me.species}
              mood="happy"
              size={110}
              bob
              holding={onFirst >= me.workers / 2 ? g0.emoji : g1.emoji}
            />
            <div>
              <h2 style={{ marginBottom: 4 }}>
                {me.flag} {me.name}
              </h2>
              <p style={{ marginBottom: 0 }}>
                You have <strong>{me.workers} workers</strong>. One worker makes{' '}
                {unitsOf(g0, me.productivity[0])} or {unitsOf(g1, me.productivity[1])} per round.
              </p>
            </div>
          </div>
          <Panel title="Everyone’s productivity">
            <ProductivityTable state={state} reveal={false} />
            <p className="small muted" style={{ marginTop: 8, marginBottom: 0 }}>
              Cost of 1 {g0.emoji} is how many {g1.emoji} a country gives up to make it: its
              opportunity cost.
            </p>
          </Panel>
          <AdvantageQuiz state={state} />
        </div>
        <div className="stack">
          <Panel title="Assign your workers">
            <label htmlFor="alloc" className="field__label">
              Workers making {g0.name.toLowerCase()}: {onFirst} of {me.workers}
            </label>
            <input
              id="alloc"
              type="range"
              min={0}
              max={me.workers}
              value={onFirst}
              onChange={(e) => dispatch({ type: 'allocate', onFirst: Number(e.target.value) })}
            />
            <div className="row row--between small" style={{ fontWeight: 700 }}>
              <span>All {g1.emoji}</span>
              <span>All {g0.emoji}</span>
            </div>
            <div className="stats" style={{ marginTop: 12 }}>
              <Stat label={`${g0.name} made`} value={unitsOf(g0, bundle[0])} />
              <Stat label={`${g1.name} made`} value={unitsOf(g1, bundle[1])} />
            </div>
            <Callout>
              <span className="small">
                Going it alone, your most balanced choice is {autarky.onFirst} workers on {g0.emoji}
                , giving {unitsOf(g0, autarky.bundle[0])} and {unitsOf(g1, autarky.bundle[1])}.
                Trade can beat that, but only if you specialize in the right thing.
              </span>
            </Callout>
            <div style={{ marginTop: 14 }}>
              <Button size="big" onClick={() => dispatch({ type: 'produce' })}>
                Produce and open the border
              </Button>
            </div>
          </Panel>
          <Panel>
            <PpfChart
              state={state}
              points={[
                { label: 'Your plan', color: SERIES.blue, at: bundle },
                { label: 'Best without trade', color: SERIES.pink, at: autarky.bundle },
              ]}
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- trade

function TradePhase({ state, dispatch }: { state: trade.TradeState; dispatch: Dispatch }) {
  const { player } = usePlayer();
  const n = state.negotiation!;
  const me = state.countries[0]!;
  const partner = state.countries[n.partner]!;
  const inv = state.inventory[0]!;
  const partnerInv = state.inventory[n.partner]!;
  const [good, setGood] = useState<trade.GoodIndex>(inv[0] >= inv[1] ? 0 : 1);
  const other = trade.other(good);
  const [give, setGive] = useState(Math.max(1, Math.floor(inv[good] / 4)));
  const [get, setGet] = useState(
    Math.max(
      1,
      Math.ceil(trade.breakEvenPrice(me, good, Math.max(1, Math.floor(inv[good] / 4))) * 1.4),
    ),
  );
  const breakEven = trade.breakEvenPrice(me, good, give);
  const goodForMe = get >= breakEven - 1e-9;
  const g = state.goods[good];
  const h = state.goods[other];
  const open = n.status === 'open';
  const counterForMe = n.counter
    ? n.counter.giver === 0
      ? n.counter.get >= trade.breakEvenPrice(me, n.counter.good, n.counter.give) - 1e-9
      : n.counter.get <= n.counter.give * trade.opportunityCost(me, n.counter.good) + 1e-9
    : false;
  const speciesOf = useMemo(() => {
    const map = new Map(state.countries.map((c) => [c.name, c.species]));
    return (name: string) => map.get(name);
  }, [state.countries]);

  const lastLine = n.chat[n.chat.length - 1];
  return (
    <div className="grid-2">
      <div className="stack">
        <div className="stage">
          <div className="row" style={{ justifyContent: 'space-around', alignItems: 'flex-end' }}>
            <div style={{ textAlign: 'center' }}>
              <Chibi
                species={me.species}
                mood={n.status === 'deal' ? 'happy' : 'neutral'}
                size={104}
                hopKey={n.status === 'deal' ? 'deal' : undefined}
              />
              <div style={{ fontWeight: 800 }}>
                {me.flag} {player.name === 'You' ? me.name : player.name}
              </div>
              <div className="small">
                {unitsOf(state.goods[0], inv[0])} · {unitsOf(state.goods[1], inv[1])}
              </div>
            </div>
            <span style={{ fontSize: 36 }} aria-hidden="true">
              🤝
            </span>
            <div style={{ textAlign: 'center' }}>
              <Chibi
                species={partner.species}
                mood={lastLine?.from === partner.name ? (lastLine.mood ?? 'neutral') : 'neutral'}
                size={104}
              />
              <div style={{ fontWeight: 800 }}>
                {partner.flag} {partner.name}
              </div>
              <div className="small">
                {unitsOf(state.goods[0], partnerInv[0])} · {unitsOf(state.goods[1], partnerInv[1])}
              </div>
            </div>
          </div>
        </div>
        <Panel title={`Talks with ${partner.name}`}>
          <ChatLog lines={n.chat} you={player} speciesOf={speciesOf} />
        </Panel>
      </div>

      <div className="stack">
        <Panel title="Make an offer">
          <div className="stack">
            <Field label="I give">
              <div className="row">
                <Stepper
                  label="Units I give"
                  value={give}
                  min={1}
                  max={Math.max(1, inv[good])}
                  onChange={setGive}
                  disabled={!open}
                />
                <Segmented
                  label="Good I give"
                  options={state.goods.map((x, i) => ({
                    value: i as trade.GoodIndex,
                    label: `${x.emoji} ${x.name}`,
                  }))}
                  value={good}
                  onChange={(v) => setGood(v)}
                />
              </div>
            </Field>
            <Field label={`I want back (${h.emoji} ${h.name})`}>
              <Stepper
                label="Units I want back"
                value={get}
                min={1}
                max={999}
                onChange={setGet}
                disabled={!open}
              />
            </Field>
            <div className="row">
              {goodForMe ? (
                <Chip tone="good">Better than making {h.emoji} yourself</Chip>
              ) : (
                <Chip tone="bad">You would lose out</Chip>
              )}
              <span className="small muted">
                Break-even: {breakEven.toFixed(1)} {h.emoji} for {give} {g.emoji}
              </span>
            </div>
            <div className="row">
              <Button
                disabled={!open || inv[good] < give}
                onClick={() => dispatch({ type: 'propose', good, give, get })}
              >
                Send offer
              </Button>
              {n.counter && n.status !== 'deal' ? (
                <Button variant="secondary" onClick={() => dispatch({ type: 'acceptCounter' })}>
                  Accept {partner.name}'s offer {counterForMe ? '👍' : ''}
                </Button>
              ) : null}
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Offers left with {partner.name}:{' '}
              {Math.max(0, state.config.maxProposals - n.proposals)}
            </p>
          </div>
        </Panel>
        <Panel>
          <div className="row row--between">
            <span>
              {n.status === 'deal'
                ? 'Deal done! Ready for the next country.'
                : n.status === 'stalled'
                  ? 'Talks have stalled. Accept their last offer or move on.'
                  : 'You can always walk away without a deal.'}
            </span>
            <Button
              variant={n.status === 'open' ? 'secondary' : 'primary'}
              onClick={() => dispatch({ type: 'finishRound' })}
            >
              {state.round + 1 >= trade.TRADE_ROUNDS ? 'Finish trading' : 'Next country'}
            </Button>
          </div>
        </Panel>
        <Panel>
          <PpfChart
            state={state}
            points={[
              { label: 'What you made', color: SERIES.grape, at: state.produced[0]! },
              { label: 'What you hold now', color: SERIES.blue, at: inv },
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- results

function Results({
  state,
  onReplay,
  onSetup,
}: {
  state: trade.TradeState;
  onReplay: () => void;
  onSetup: () => void;
}) {
  const sum = trade.summarizeTrade(state);
  const mine = sum.outcomes[0]!;
  const [g0, g1] = state.goods;
  const worldGain0 = sum.worldProduced[0] - sum.worldAutarky[0];
  const worldGain1 = sum.worldProduced[1] - sum.worldAutarky[1];
  const myComp = sum.comparative[0].includes(0) ? g0 : g1;
  return (
    <div className="stack">
      <div className="grid-2">
        <div className="stage" style={{ textAlign: 'center' }}>
          <Chibi
            species={mine.country.species}
            mood={mine.beyondPpf ? 'happy' : mine.gain >= 0 ? 'neutral' : 'sad'}
            size={130}
            hopKey="end"
          />
          <h2
            className="stamp"
            style={{
              display: 'inline-block',
              background: '#fff',
              border: 'var(--line)',
              borderRadius: 14,
              padding: '6px 16px',
              marginTop: 8,
            }}
          >
            {mine.beyondPpf
              ? 'Beyond your frontier!'
              : mine.gain > 0
                ? 'Better off than alone'
                : 'No gains this time'}
          </h2>
          <p style={{ margin: '8px auto 0' }}>
            You ended with {unitsOf(g0, mine.final[0])} and {unitsOf(g1, mine.final[1])}. Alone, the
            best you could do was {unitsOf(g0, mine.autarky[0])} and {unitsOf(g1, mine.autarky[1])}.
          </p>
        </div>
        <Panel>
          <PpfChart
            state={state}
            points={[
              { label: 'Best without trade', color: SERIES.pink, at: mine.autarky },
              { label: 'What you made', color: SERIES.grape, at: mine.produced },
              { label: 'What you ended with', color: SERIES.blue, at: mine.final },
            ]}
          />
        </Panel>
      </div>

      <Panel title="How every country did">
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Country</th>
                <th className="num">Made</th>
                <th className="num">Ended with</th>
                <th className="num">Alone, at best</th>
                <th className="num">Wellbeing vs. alone</th>
                <th>Beyond PPF?</th>
              </tr>
            </thead>
            <tbody>
              {sum.outcomes.map((o) => (
                <tr key={o.country.id} className={o.country.isPlayer ? 'is-you' : ''}>
                  <td>
                    {o.country.flag} {o.country.name}
                  </td>
                  <td className="num">
                    {o.produced[0]} {g0.emoji} · {o.produced[1]} {g1.emoji}
                  </td>
                  <td className="num">
                    {o.final[0]} {g0.emoji} · {o.final[1]} {g1.emoji}
                  </td>
                  <td className="num">
                    {o.autarky[0]} {g0.emoji} · {o.autarky[1]} {g1.emoji}
                  </td>
                  <td className="num">{signed(Math.round(o.gain * 100))}%</td>
                  <td>{o.beyondPpf ? <Chip tone="good">Yes</Chip> : <Chip>No</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="stats" style={{ marginTop: 14 }}>
          <Stat
            label={`World ${g0.name.toLowerCase()} vs. no trade`}
            value={`${signed(worldGain0)} ${g0.emoji}`}
          />
          <Stat
            label={`World ${g1.name.toLowerCase()} vs. no trade`}
            value={`${signed(worldGain1)} ${g1.emoji}`}
          />
          <Stat label="Your wellbeing change" value={pct(mine.gain)} />
        </div>
      </Panel>

      <Panel title="The full picture">
        <ProductivityTable state={state} reveal />
      </Panel>

      <Lesson
        terms={[
          {
            term: 'Opportunity cost',
            def: `What you give up to make one more unit. For you, 1 ${g0.emoji} cost ${mine.opportunityCost[0].toFixed(2)} ${g1.emoji}.`,
          },
          {
            term: 'Absolute advantage',
            def: 'Making more of a good per worker than anyone else. It does not decide who should make what.',
          },
          {
            term: 'Comparative advantage',
            def: `Making a good at a lower opportunity cost than others. Yours was ${myComp.name.toLowerCase()} ${myComp.emoji}.`,
          },
          {
            term: 'Specialization',
            def: 'Putting your workers into your comparative-advantage good raises total world output.',
          },
          {
            term: 'Gains from trade',
            def: 'Trading at a price between two countries’ opportunity costs lets both consume beyond their own frontier.',
          },
        ]}
      >
        <p>
          Countries that specialized in their comparative advantage and traded at prices between
          their opportunity costs ended up outside their own PPF. That point was impossible to reach
          alone.
        </p>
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
