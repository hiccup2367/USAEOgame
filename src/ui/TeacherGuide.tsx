import type { CSSProperties } from 'react';
import { GAMES } from '@/games/registry';
import { Chibi } from './art/Chibi';
import { Button, Chip } from './components';

const GUIDE: Record<string, { run: string; settings: string; ask: readonly string[] }> = {
  trade: {
    run: 'Students allocate workers, then trade once with each of three AI countries. Results compare their final bundle with the best they could make alone.',
    settings: 'Pick the goods (or let the game choose) and the number of workers.',
    ask: [
      'Which country had an absolute advantage in both goods? Did it still gain from trade? Why?',
      'What range of prices made a trade worth it for both sides?',
      'Did anyone end up outside their own PPF? How is that possible?',
    ],
  },
  nash: {
    run: 'Students play a repeated two-player game against a rival with a hidden strategy, chatting between rounds.',
    settings:
      'Choose a prisoner’s dilemma (bakery or bubble tea) or a coordination game (study group). You can fix the rival’s personality to compare across the class.',
    ask: [
      'Is there a choice that is best no matter what your rival does?',
      'Why didn’t you both land on the outcome with the most combined points?',
      'When did promises help, and when were they worthless? What changes if the game never ends?',
    ],
  },
  market: {
    run: 'A live double auction with eight buyers and eight sellers. Each student is one trader. Prices are not set by anyone.',
    settings:
      'Choose the student’s role and a shock (demand or cost, up or down) that hits from day 3.',
    ask: [
      'How close did prices get to the equilibrium the curves predict? How fast?',
      'After the news, which curve moved? Which way did price and quantity go?',
      'Use the price slider: what happens with a price ceiling below equilibrium?',
    ],
  },
  commons: {
    run: 'Five neighbors fish (or log) a shared resource across three phases: no rules, an unenforced handshake deal, and an enforced quota.',
    settings:
      'Pick fishery or forest, which phases to run, rounds per phase, and whether to refill the resource between phases.',
    ask: [
      'Why did the resource shrink in the free-for-all even though nobody wanted it gone?',
      'Who broke the handshake deal? What would stop them?',
      'Real-world quotas: fisheries, carbon permits, water rights. What makes them work?',
    ],
  },
  factory: {
    run: 'Five factories choose output each round. Smoke harms the whole town. Clean tech and a pollution tax arrive part-way through.',
    settings: 'Set when clean tech and the tax arrive, and try a tax that is too low or too high.',
    ask: [
      'Before the tax, why did clean tech not pay off for a profit-maximizing owner?',
      'How did the tax change output, smoke and town welfare?',
      'What happens with a tax set above or below the true damage?',
    ],
  },
};

export function TeacherGuide({ onExit }: { onExit: () => void }) {
  return (
    <div className="stack">
      <header className="topbar">
        <Button variant="secondary" size="small" onClick={onExit}>
          All games
        </Button>
        <h1 className="topbar__title">Teacher guide</h1>
      </header>
      <section className="panel">
        <h2>Running Chibinomics in class</h2>
        <p>
          Each student plays on their own device against AI classmates who have distinct, consistent
          personalities. A game takes 10 to 15 minutes. Then bring the class together: students
          compare their results tables, which differ because every game draws new numbers and
          opponents.
        </p>
        <p>
          The setup screen of each game doubles as your control panel. Settings marked teacher
          setting let you run a controlled comparison, such as half the class with a tax and half
          without.
        </p>
        <p style={{ marginBottom: 0 }}>
          Nothing is collected or sent anywhere. Progress is kept only in the browser on that
          device.
        </p>
      </section>
      {GAMES.map((g) => {
        const guide = GUIDE[g.id]!;
        return (
          <section
            key={g.id}
            className="panel guide"
            style={{ '--accent': g.accent, '--accent-deep': g.accentDeep } as CSSProperties}
          >
            <div className="guide__head">
              <Chibi species={g.mascot} holding={g.prop} size={64} mood="happy" />
              <div>
                <h2 style={{ marginBottom: 6 }}>
                  {g.number}. {g.title}
                </h2>
                <div className="row" style={{ gap: 6 }}>
                  {g.concepts.map((c) => (
                    <Chip key={c} tone="accent">
                      {c}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
            <p>
              <strong>How it runs.</strong> {guide.run}
            </p>
            <p>
              <strong>Your settings.</strong> {guide.settings}
            </p>
            <p style={{ marginBottom: 4 }}>
              <strong>Discussion questions</strong>
            </p>
            <ul style={{ marginTop: 0 }}>
              {guide.ask.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
