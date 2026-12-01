import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { findGame } from '@/games/registry';
import { Chibi } from './art/Chibi';
import { Button } from './components';
import { Home } from './Home';
import { PlayerProvider } from './lib/player';
import { useProgress } from './lib/progress';
import { useHashRoute } from './lib/router';
import { TeacherGuide } from './TeacherGuide';

class ErrorBoundary extends Component<
  { children: ReactNode; onReset: () => void },
  { error: Error | null }
> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Game crashed', error, info.componentStack);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="panel" role="alert" style={{ textAlign: 'center' }}>
        <Chibi species="frog" mood="sad" size={110} />
        <h2>This game hit a snag</h2>
        <p className="muted" style={{ margin: '0 auto 16px' }}>
          Something went wrong while running the round. Head back and start it again.
        </p>
        <Button
          onClick={() => {
            this.setState({ error: null });
            this.props.onReset();
          }}
        >
          Back to all games
        </Button>
      </div>
    );
  }
}

function Loading() {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: 320 }} role="status">
      <Chibi species="chick" mood="surprised" size={90} bob />
      <span className="muted">Setting up the classroom…</span>
    </div>
  );
}

export function App() {
  const [route, navigate] = useHashRoute();
  const { progress, record } = useProgress();
  const game = findGame(route);
  const goHome = () => navigate('');

  let page: ReactNode;
  if (game) {
    const Game = game.component;
    page = (
      <ErrorBoundary key={game.id} onReset={goHome}>
        <Suspense fallback={<Loading />}>
          <Game onExit={goHome} onFinish={(score) => record(game.id, score)} />
        </Suspense>
      </ErrorBoundary>
    );
  } else if (route === 'teachers') {
    page = <TeacherGuide onExit={goHome} />;
  } else {
    page = <Home progress={progress} onPlay={navigate} onTeachers={() => navigate('teachers')} />;
  }

  return (
    <PlayerProvider>
      <main className="app">{page}</main>
      <footer className="site-footer app">
        Chibinomics is free and open source under the MIT license. Every game runs in your browser;
        nothing is sent anywhere.
      </footer>
    </PlayerProvider>
  );
}
