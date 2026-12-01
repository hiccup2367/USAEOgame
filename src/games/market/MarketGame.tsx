import { useEffect, useMemo, useReducer, useState } from 'react';
import { market } from '@/engine';
import { Chibi } from '@/ui/art/Chibi';
import { XYChart, type Series } from '@/ui/charts/XYChart';
import { SERIES } from '@/ui/charts/scale';
import {
  Button,
  Callout,
  Chip,
  Field,
  GameShell,
  Lesson,
  Notice,
  Panel,
  RoundTrack,
  Segmented,
  Stat,
  Stepper,
} from '@/ui/components';
import { fmt, pct, signed } from '@/ui/lib/format';
import { castOptions, newSeed, usePlayer } from '@/ui/lib/player';
import type { GameProps } from '../registry';

const ACCENT = '#ffdc73';
const ACCENT_DEEP = '#b07a0a';
const ITEM = '🍡';

type Settings = { side: market.Side | 'random'; shock: market.Shock; periods: number };

export default function MarketGame({ onExit, onFinish }: GameProps) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings>({ side: 'random', shock: 'demand-up', periods: 4 });
  const [gameKey, setGameKey] = useState(0);

  if (!settings) {
    return (
      <GameShell accent={ACCENT} accentDeep={ACCENT_DEEP} title="Mochi Market" onExit={onExit}>
        <div className="grid-2">
          <div className="stage" style={{ minHeight: 260 }}>
            <div className="row" style={{ justifyContent: 'center', alignItems: 'flex-end' }}>
              <Chibi species="chick" size={96} mood="happy" holding="💴" bob />
              <div className="stall" aria-hidden="true">
                {ITEM}
                {ITEM}
                {ITEM}
              </div>
              <Chibi species="panda" size={96} mood="neutral" holding={ITEM} bob />
            </div>
            <p style={{ textAlign: 'center', margin: '12px auto 0' }}>
              Eight buyers and eight sellers meet at the night market. Nobody posts a price. It has
              to emerge.
            </p>
          </div>
          <Panel title="How it works">
            <ul style={{ paddingLeft: 20, marginTop: 0 }}>
              <li>
                Buyers have a secret value for one box of mochi. Sellers have a secret cost to make
                one.
              </li>
              <li>Anyone can shout a bid or an ask. When a bid meets an ask, they trade.</li>
              <li>
                Each person trades at most one box per market day. Profit is the gap between your
                price and your secret number.
              </li>
            </ul>
            <div className="stack">
              <Field label="Your role">
                <Segmented
                  label="Role"
                  options={[
                    { value: 'random', label: '🎲 Random' },
                    { value: 'buyer', label: '🛍️ Buyer' },
                    { value: 'seller', label: '🏪 Seller' },
                  ]}
                  value={draft.side}
                  onChange={(side) => setDraft({ ...draft, side })}
                />
              </Field>
              <Field
                label="Market shock (teacher setting)"
                hint="Hits from day 3 onward so students can compare before and after."
              >
                <select
                  className="input"
                  value={draft.shock}
                  onChange={(e) => setDraft({ ...draft, shock: e.target.value as market.Shock })}
                >
                  {Object.entries(market.SHOCKS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Market days">
                <Stepper
                  label="Market days"
                  value={draft.periods}
                  min={3}
                  max={6}
                  onChange={(periods) => setDraft({ ...draft, periods })}
                />
              </Field>
              <div>
                <Button size="big" onClick={() => setSettings(draft)}>
                  Open the stalls
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </GameShell>
    );
  }
  return (
    <MarketPlay
      key={gameKey}
      settings={settings}
      onExit={onExit}
      onFinish={onFinish}
      onReplay={() => setGameKey((k) => k + 1)}
      onSetup={() => setSettings(null)}
    />
  );
}

type Dispatch = (a: market.MarketAction) => void;

function MarketPlay({
  settings,
  onExit,
  onFinish,
  onReplay,
  onSetup,
}: GameProps & { settings: Settings; onReplay: () => void; onSetup: () => void }) {
  const { player } = usePlayer();
  const [state, dispatch] = useReducer(market.marketReducer, null, () => {
    const seed = newSeed();
    const side: market.Side =
      settings.side === 'random' ? (seed % 2 ? 'buyer' : 'seller') : settings.side;
    return market.createMarketGame({
      ...market.DEFAULT_MARKET_CONFIG,
      seed,
      playerSide: side,
      shock: settings.shock,
      periods: settings.periods,
      player: castOptions(player),
    });
  });
  const [speed, setSpeed] = useState<0 | 1 | 2>(1);

  useEffect(() => {
    if (state.phase !== 'trading' || speed === 0) return;
    const id = window.setInterval(() => dispatch({ type: 'tick' }), speed === 1 ? 650 : 260);
    return () => window.clearInterval(id);
  }, [state.phase, speed]);

  const finished = state.phase === 'results';
  useEffect(() => {
    if (finished) onFinish(market.summarizeMarket(state).reduce((s, p) => s + p.playerProfit, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  return (
    <GameShell
      accent={ACCENT}
      accentDeep={ACCENT_DEEP}
      title="Mochi Market"
      onExit={onExit}
      right={
        state.phase !== 'results' ? (
          <RoundTrack total={state.config.periods} current={state.period} label="Market day" />
        ) : null
      }
    >
      {state.phase === 'briefing' ? <Briefing state={state} dispatch={dispatch} /> : null}
      {state.phase === 'trading' ? (
        <Trading state={state} dispatch={dispatch} speed={speed} setSpeed={setSpeed} />
      ) : null}
      {state.phase === 'review' ? <Review state={state} dispatch={dispatch} /> : null}
      {state.phase === 'results' ? (
        <MarketResults state={state} onReplay={onReplay} onSetup={onSetup} />
      ) : null}
    </GameShell>
  );
}

function RoleCard({ state }: { state: market.MarketState }) {
  const me = market.player(state);
  const limit = market.limitOf(state, me, state.period);
  const buyer = me.side === 'buyer';
  return (
    <div className="role-card">
      <Chibi species={me.species} size={84} mood="happy" holding={buyer ? '💴' : ITEM} />
      <div>
        <Chip tone="accent">{buyer ? 'Buyer' : 'Seller'}</Chip>
        <div className="role-card__num">{limit}</div>
        <div className="small">
          {buyer
            ? `A box is worth ${limit} coins to you. Buy for less and keep the difference.`
            : `A box costs you ${limit} coins to make. Sell for more and keep the difference.`}
        </div>
      </div>
    </div>
  );
}

function Briefing({ state, dispatch }: { state: market.MarketState; dispatch: Dispatch }) {
  const shocked = state.config.shock !== 'none' && state.period === state.config.shockPeriod;
  return (
    <div className="grid-2">
      <div className="stack">
        {shocked ? (
          <div className="newsflash stamp" role="status">
            <span className="small" style={{ fontWeight: 800 }}>
              Breaking news
            </span>
            <h2 style={{ margin: '4px 0 0' }}>{market.SHOCKS[state.config.shock].headline}</h2>
          </div>
        ) : null}
        <Panel title={`Market day ${state.period + 1}`}>
          <RoleCard state={state} />
          {state.period > 0 ? (
            <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>
              Your number{shocked ? ' may have changed' : ' is the same as yesterday'}. Use what you
              saw last day to guess where prices will land.
            </p>
          ) : null}
        </Panel>
      </div>
      <Panel title="Before the bell">
        <ul style={{ paddingLeft: 20, marginTop: 0 }}>
          <li>
            Post a bid (buyers) or ask (sellers). It must beat the current best one to show on the
            board.
          </li>
          <li>Or grab the best offer on the board right away.</li>
          <li>The day ends after a while or once no more good trades are possible.</li>
        </ul>
        <Button size="big" onClick={() => dispatch({ type: 'open' })}>
          Ring the bell
        </Button>
      </Panel>
    </div>
  );
}

function Trading({
  state,
  dispatch,
  speed,
  setSpeed,
}: {
  state: market.MarketState;
  dispatch: Dispatch;
  speed: 0 | 1 | 2;
  setSpeed: (s: 0 | 1 | 2) => void;
}) {
  const me = market.player(state);
  const limit = market.limitOf(state, me, state.period);
  const buyer = me.side === 'buyer';
  const done = state.done.includes(me.id);
  const [price, setPrice] = useState(buyer ? Math.round(limit * 0.6) : Math.round(limit * 1.4));
  const standing = buyer ? state.bestAsk : state.bestBid;
  const takeProfit = standing ? (buyer ? limit - standing.price : standing.price - limit) : 0;
  const myTx = state.transactions.find(
    (t) => t.period === state.period && (t.buyerId === me.id || t.sellerId === me.id),
  );
  const progress = state.tick / state.config.ticksPerPeriod;
  const byId = useMemo(() => new Map(state.traders.map((t) => [t.id, t])), [state.traders]);
  const lastTrade = state.feed.find((e) => e.kind === 'trade');

  return (
    <div className="grid-2">
      <div className="stack">
        <div className="stage">
          <div className="board" aria-live="polite">
            <div className="board__cell">
              <span className="small">Best bid</span>
              <strong>{state.bestBid ? state.bestBid.price : '–'}</strong>
              <span className="small">
                {state.bestBid ? byId.get(state.bestBid.traderId)?.name : 'nobody yet'}
              </span>
            </div>
            <div className="board__cell">
              <span className="small">Best ask</span>
              <strong>{state.bestAsk ? state.bestAsk.price : '–'}</strong>
              <span className="small">
                {state.bestAsk ? byId.get(state.bestAsk.traderId)?.name : 'nobody yet'}
              </span>
            </div>
            <div className="board__cell">
              <span className="small">Last trade</span>
              <strong>{lastTrade && lastTrade.kind === 'trade' ? lastTrade.tx.price : '–'}</strong>
              <span className="small">
                {market.periodTransactions(state, state.period).length} trades today
              </span>
            </div>
          </div>
          <div className="crowd">
            {state.traders.map((t) => {
              const traded = state.done.includes(t.id);
              const quoting = state.bestBid?.traderId === t.id || state.bestAsk?.traderId === t.id;
              return (
                <div
                  key={t.id}
                  className={`crowd__member ${traded ? 'is-done' : ''}`}
                  title={`${t.name}, ${t.side}`}
                >
                  <Chibi
                    species={t.species}
                    size={44}
                    mood={traded ? 'happy' : quoting ? 'surprised' : 'neutral'}
                    holding={t.side === 'buyer' ? '💴' : ITEM}
                  />
                  <span className="small">{t.isPlayer ? 'You' : t.name}</span>
                </div>
              );
            })}
          </div>
          <div className="timer" aria-label={`Day ${Math.round(progress * 100)} percent over`}>
            <span style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
        <Panel title="Market chatter">
          <ul className="feed">
            {state.feed.length === 0 ? <li className="muted">Quiet so far…</li> : null}
            {state.feed.map((e, i) => (
              <li key={`${state.tick}-${i}`}>
                {e.kind === 'trade' ? (
                  <>
                    🎉 <strong>{byId.get(e.tx.buyerId)?.name}</strong> bought from{' '}
                    <strong>{byId.get(e.tx.sellerId)?.name}</strong> at{' '}
                    <strong>{e.tx.price}</strong>
                  </>
                ) : (
                  <>
                    {e.kind === 'bid' ? '🛍️' : '🏪'}{' '}
                    {byId.get(e.traderId)?.isPlayer ? 'You' : byId.get(e.traderId)?.name}{' '}
                    {e.kind === 'bid' ? 'bids' : 'asks'} {e.price}
                  </>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="stack">
        <Panel>
          <RoleCard state={state} />
        </Panel>
        <Panel title={done ? 'You traded today' : buyer ? 'Place your bid' : 'Set your ask'}>
          {done && myTx ? (
            <p role="status">
              You {buyer ? 'bought' : 'sold'} a box at <strong>{myTx.price}</strong> for a profit of{' '}
              <strong>{market.playerProfit(state, myTx)}</strong> coins. Watch how the rest of the
              market settles.
            </p>
          ) : (
            <div className="stack">
              <div className="row">
                <Stepper
                  label={buyer ? 'Bid price' : 'Ask price'}
                  value={price}
                  min={1}
                  max={200}
                  onChange={setPrice}
                />
                <Button onClick={() => dispatch({ type: 'quote', price })}>
                  {buyer ? 'Post bid' : 'Post ask'}
                </Button>
              </div>
              <Button
                variant="secondary"
                disabled={!standing || takeProfit < 0}
                onClick={() => dispatch({ type: 'acceptBest' })}
              >
                {!standing
                  ? `No ${buyer ? 'asks' : 'bids'} to take yet`
                  : takeProfit < 0
                    ? `Best ${buyer ? 'ask' : 'bid'} of ${standing.price} would lose you money`
                    : `${buyer ? 'Buy' : 'Sell'} now at ${standing.price} (profit ${takeProfit})`}
              </Button>
              {state.notice ? <Notice>{state.notice}</Notice> : null}
            </div>
          )}
        </Panel>
        <Panel>
          <div className="row row--between">
            <Segmented
              label="Speed"
              options={[
                { value: 0 as const, label: '⏸ Pause' },
                { value: 1 as const, label: '▶ Normal' },
                { value: 2 as const, label: '⏩ Fast' },
              ]}
              value={speed}
              onChange={setSpeed}
            />
            <Button variant="ghost" onClick={() => dispatch({ type: 'fastForward' })}>
              Skip to end of day
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function pricePathSeries(state: market.MarketState, upTo: number): Series[] {
  const t = state.config.ticksPerPeriod;
  const eqPoints = Array.from({ length: upTo + 1 }, (_, p) => {
    const mid = market.equilibriumFor(state, p).priceMid;
    return [
      { x: p, y: mid },
      { x: p + 1, y: mid },
    ];
  }).flat();
  return [
    { id: 'eq', label: 'Equilibrium price', color: SERIES.grape, points: eqPoints, dashed: true },
    {
      id: 'tx',
      label: 'Trades',
      color: SERIES.blue,
      kind: 'dots',
      points: state.transactions
        .filter((x) => x.period <= upTo)
        .map((x) => ({ x: x.period + x.tick / t, y: x.price })),
    },
  ];
}

function Review({ state, dispatch }: { state: market.MarketState; dispatch: Dispatch }) {
  const s = market.summarizePeriod(state, state.period);
  const last = state.period + 1 >= state.config.periods;
  return (
    <div className="grid-2">
      <div className="stack">
        <Panel title={`Day ${state.period + 1} wrap-up`}>
          <div className="stats">
            <Stat label="Trades" value={s.trades} hint={`Equilibrium: ${s.equilibrium.quantity}`} />
            <Stat
              label="Average price"
              value={s.averagePrice === null ? '–' : fmt(s.averagePrice, 1)}
              hint={`Equilibrium: ${eqRange(s.equilibrium)}`}
            />
            <Stat label="Efficiency" value={pct(s.efficiency)} hint="Gains captured vs. the max" />
            <Stat label="Your profit" value={signed(s.playerProfit)} />
          </div>
        </Panel>
        <Callout>
          {s.averagePrice === null
            ? 'No trades happened today. Were bids and asks too far apart?'
            : Math.abs(s.averagePrice - s.equilibrium.priceMid) < 6
              ? 'Prices landed close to equilibrium, even though nobody knew the curves. That is the invisible hand at work.'
              : s.averagePrice > s.equilibrium.priceMid
                ? 'Prices ran above equilibrium today. Expect sellers to have an easy time and buyers to push back tomorrow.'
                : 'Prices ran below equilibrium today. Expect buyers to have an easy time and sellers to hold out tomorrow.'}
        </Callout>
        <div>
          <Button size="big" onClick={() => dispatch({ type: 'continue' })}>
            {last ? 'See the big picture' : 'Next market day'}
          </Button>
        </div>
      </div>
      <Panel>
        <XYChart
          title="Trade prices so far"
          xLabel="Market day"
          yLabel="Price"
          xDomain={[0, state.config.periods]}
          yDomain={[0, 130]}
          integerX
          formatX={(x) => String(Math.floor(x) + (Number.isInteger(x) ? 0 : 1))}
          series={pricePathSeries(state, state.period)}
        />
      </Panel>
    </div>
  );
}

const eqRange = (e: market.Equilibrium) =>
  e.priceLow === e.priceHigh ? String(e.priceLow) : `${fmt(e.priceLow)}–${fmt(e.priceHigh)}`;

function MarketResults({
  state,
  onReplay,
  onSetup,
}: {
  state: market.MarketState;
  onReplay: () => void;
  onSetup: () => void;
}) {
  const periods = market.summarizeMarket(state);
  const shock = state.config.shock;
  const before = market.limitsFor(state, 0);
  const after = market.limitsFor(state, state.config.periods - 1);
  const eqBefore = market.equilibrium(before.values, before.costs);
  const eqAfter = market.equilibrium(after.values, after.costs);
  const [probe, setProbe] = useState(Math.round(eqAfter.priceMid) - 20);
  const imbalance = market.imbalanceAt(after.values, after.costs, probe);
  const total = periods.reduce((s, p) => s + p.playerProfit, 0);
  const demandShift = shock === 'demand-up' || shock === 'demand-down';
  const curves: Series[] = [
    {
      id: 'd0',
      label: shock !== 'none' && demandShift ? 'Demand (before)' : 'Demand',
      color: SERIES.blue,
      points: market.stepCurve(before.values, 'demand').map((p) => ({ x: p.q, y: p.p })),
      ...(shock !== 'none' && demandShift ? { dashed: true } : {}),
    },
    {
      id: 's0',
      label: shock !== 'none' && !demandShift ? 'Supply (before)' : 'Supply',
      color: SERIES.pink,
      points: market.stepCurve(before.costs, 'supply').map((p) => ({ x: p.q, y: p.p })),
      ...(shock !== 'none' && !demandShift ? { dashed: true } : {}),
    },
  ];
  if (shock !== 'none') {
    curves.push(
      demandShift
        ? {
            id: 'd1',
            label: 'Demand (after news)',
            color: SERIES.grape,
            points: market.stepCurve(after.values, 'demand').map((p) => ({ x: p.q, y: p.p })),
          }
        : {
            id: 's1',
            label: 'Supply (after news)',
            color: SERIES.grape,
            points: market.stepCurve(after.costs, 'supply').map((p) => ({ x: p.q, y: p.p })),
          },
    );
  }
  return (
    <div className="stack">
      <div className="grid-2">
        <Panel>
          <XYChart
            title="The supply and demand you all created"
            xLabel="Boxes of mochi"
            yLabel="Price"
            xDomain={[0, state.config.tradersPerSide]}
            yDomain={[0, 130]}
            integerX
            series={curves}
            refs={[{ axis: 'y', value: probe, label: `Price stuck at ${probe}`, color: '#2a2250' }]}
          />
          <label htmlFor="probe" className="field__label">
            What if the price were stuck at {probe}?
          </label>
          <input
            id="probe"
            type="range"
            min={10}
            max={125}
            value={probe}
            onChange={(e) => setProbe(Number(e.target.value))}
          />
          <p role="status" style={{ fontWeight: 800, margin: 0 }}>
            {imbalance.kind === 'shortage'
              ? `Shortage of ${imbalance.amount}: more buyers want mochi than sellers will supply.`
              : imbalance.kind === 'surplus'
                ? `Surplus of ${imbalance.amount}: sellers have boxes nobody wants at that price.`
                : 'Balanced: this price clears the market.'}
          </p>
        </Panel>
        <Panel>
          <XYChart
            title="Every trade, day by day"
            xLabel="Market day"
            yLabel="Price"
            xDomain={[0, state.config.periods]}
            yDomain={[0, 130]}
            integerX
            formatX={(x) => String(Math.floor(x) + (Number.isInteger(x) ? 0 : 1))}
            series={pricePathSeries(state, state.config.periods - 1)}
            {...(shock !== 'none'
              ? {
                  bands: [
                    {
                      axis: 'x' as const,
                      from: state.config.shockPeriod,
                      to: state.config.periods,
                      color: 'rgba(180,156,255,0.16)',
                      label: 'After the news',
                    },
                  ],
                }
              : {})}
          />
        </Panel>
      </div>

      <Panel title="Day by day">
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Day</th>
                <th className="num">Trades</th>
                <th className="num">Equilibrium quantity</th>
                <th className="num">Average price</th>
                <th className="num">Equilibrium price</th>
                <th className="num">Efficiency</th>
                <th className="num">Your profit</th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.period}>
                  <td>
                    {p.period + 1} {p.shocked ? '📰' : ''}
                  </td>
                  <td className="num">{p.trades}</td>
                  <td className="num">{p.equilibrium.quantity}</td>
                  <td className="num">{p.averagePrice === null ? '–' : fmt(p.averagePrice, 1)}</td>
                  <td className="num">{eqRange(p.equilibrium)}</td>
                  <td className="num">{pct(p.efficiency)}</td>
                  <td className="num">{signed(p.playerProfit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="stats" style={{ marginTop: 14 }}>
          <Stat label="Your total profit" value={signed(total)} />
          <Stat label="Equilibrium price before" value={eqRange(eqBefore)} />
          <Stat label="Equilibrium price after" value={eqRange(eqAfter)} />
        </div>
      </Panel>

      <Lesson
        terms={[
          {
            term: 'Demand',
            def: 'Line up every buyer’s value from highest to lowest and you get a downward-sloping demand curve.',
          },
          {
            term: 'Supply',
            def: 'Line up every seller’s cost from lowest to highest and you get an upward-sloping supply curve.',
          },
          {
            term: 'Equilibrium',
            def: 'The price where the number of willing buyers matches the number of willing sellers. Trading pulls prices toward it.',
          },
          {
            term: 'Shortage',
            def: 'Below equilibrium, more people want to buy than sell. Buyers bid prices up.',
          },
          {
            term: 'Surplus',
            def: 'Above equilibrium, more people want to sell than buy. Sellers cut prices.',
          },
          ...(shock !== 'none'
            ? [
                {
                  term: 'A shift',
                  def: `${market.SHOCKS[shock].label} moved a whole curve, so the market found a new equilibrium.`,
                },
              ]
            : []),
        ]}
      >
        <p>
          Nobody in the room knew the curves, yet prices still found their way toward equilibrium.
          Each person only looked after their own profit.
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
