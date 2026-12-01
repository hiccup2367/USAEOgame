# Chibinomics

Five short economics games for the classroom, played by a cast of tiny critters. Students trade, bargain, haggle, fish and pollute, and the core ideas of an intro economics course come out of what they decided.

| #   | Game          | What students learn                                                                         |
| --- | ------------- | ------------------------------------------------------------------------------------------- |
| 1   | Trade Wars    | Opportunity cost, absolute vs. comparative advantage, specialization, gains from trade      |
| 2   | Nash Showdown | Nash equilibrium, dominant strategies, the prisoner's dilemma, cheap talk in repeated games |
| 3   | Mochi Market  | Supply, demand, market equilibrium, shortages and surpluses, curve shifts                   |
| 4   | The Commons   | Tragedy of the commons, free riding, voluntary agreements vs. enforced quotas               |
| 5   | The Factory   | Negative externalities, private vs. social cost, market failure, Pigouvian taxes            |

Each game takes 10 to 15 minutes. Every student plays on their own device against AI classmates with consistent, hidden personalities, then the class compares results. There is no server, no account and no tracking. It is a static site that runs in any modern browser.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build:

```bash
npm run build      # outputs to dist/
npm run preview    # serve the build locally
```

`dist/` is plain static files with relative paths, so it works on GitHub Pages, Netlify, Vercel, a school intranet, or opened from a folder.

### Deploying to GitHub Pages

The repo ships with `.github/workflows/deploy.yml`. Push to `main`, then in the repo settings go to Pages and set the source to "GitHub Actions". The site goes live at `https://<user>.github.io/<repo>/`.

## How each game works

**Trade Wars.** Four countries with different productivities. Students split their workers between two goods, then trade once with each other country. AI partners accept any offer inside their opportunity cost (minus a bargaining margin), counter anything outside it, and say so when a trade can't help them. The results screen shows whether the student ended up beyond their own PPF.

**Nash Showdown.** A repeated 2x2 game against a rival with one of five strategies: tit-for-tat, grim trigger, generous tit-for-tat, win-stay lose-shift, or a sneaky one that exploits promises. Three scenarios ship: two prisoner's dilemmas and a stag hunt. The solver finds every pure equilibrium, dominant strategies, the social optimum, and the mixed equilibrium for 2x2 games.

**Mochi Market.** A continuous double auction with 8 buyers and 8 sellers, one of whom is the student. AI traders are zero-intelligence-constrained (Gode and Sunder, 1993) with a learning anchor on the previous day's prices, which reliably converges toward the competitive equilibrium. A teacher-chosen shock (demand or cost, up or down) hits from day 3.

**The Commons.** Five fishers share a logistic-growth resource with a collapse zone. The game runs a free-for-all, then a group meeting where the student proposes an unenforced limit, then a ranger-enforced quota. AI fishers include a steward, a maximizer, a conditional cooperator and a free rider who agrees to every deal and then cheats.

**The Factory.** Five factories pick output each round. Each unit of smoke does $6 of damage spread across the town. Clean tech can be bought part-way through, and a pollution tax arrives later. With the default numbers, clean tech loses money for a selfish owner without the tax and pays for itself with it, which is the point.

## Screenshots

| Trade Wars negotiation                          | Mochi Market results                                 | The Commons results                                  |
| ----------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| ![Trade Wars](docs/screenshots/trade-trade.png) | ![Mochi Market](docs/screenshots/market-results.png) | ![The Commons](docs/screenshots/commons-results.png) |

## Teacher settings

The setup screen of each game is the teacher's control panel: the goods and workforce in Trade Wars, the scenario and rival personality in Nash Showdown, the role and market shock in Mochi Market, which phases run in The Commons, and the tax timing and rate (including deliberately wrong rates) in The Factory. The in-app Teacher guide has discussion questions for each game.

## Project layout

```
src/
  engine/          pure TypeScript simulation, no React, no DOM
    core/          seeded RNG, math helpers, shared types
    trade/         Ricardian model + trade reducer
    nash/          normal-form solver, scenarios, repeated-game reducer
    market/        supply/demand curves, double auction reducer
    commons/       logistic resource model, commons reducer
    factory/       externality economics, factory reducer
  games/           one folder per game: setup, play and results screens
  ui/              design system, SVG chibi art, charts, app shell
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit, and [docs/DESIGN.md](docs/DESIGN.md) for the visual system.

## Quality checks

```bash
npm run typecheck   # strict TypeScript, noUncheckedIndexedAccess, exactOptionalPropertyTypes
npm run lint        # ESLint, including a rule that bans Math.random and Date.now in engines
npm run test        # Vitest suite for every engine
npm run coverage    # tests with coverage thresholds
npm run check       # all of the above plus a production build
```

CI runs the full set on every push and pull request.

## Browser support

Current Chrome, Edge, Firefox and Safari, on desktop, Chromebook, tablet and phone. Respects `prefers-reduced-motion`. Every chart has a "Show as table" view.

## License

MIT. See [LICENSE](LICENSE).
