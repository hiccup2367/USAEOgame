# Architecture

Chibinomics splits cleanly into a simulation layer and a presentation layer. The simulation never imports React, never touches the DOM and never reads the clock, so it can be tested in Node and could run unchanged on a game server later.

## Engines are reducers

Every game exposes the same shape:

```ts
createXGame(config): XState            // build the initial state from a config
xReducer(state, action): XState        // the only way state changes
summarizeX(state): XSummary            // derived numbers for results screens
```

The UI holds the state with `useReducer(xReducer, ...)` and dispatches actions. Reducers return the same object when an action is not valid in the current phase, which makes "ignored" easy to test (`expect(reducer(s, a)).toBe(s)`).

States are plain, readonly, serializable data. No classes, no functions, no `Map`s. That means a game can be saved to `localStorage`, sent over a socket, or replayed from an action log.

## Determinism

Each state carries a 32-bit `seed`. A reducer that needs randomness does this:

```ts
const rng = createRng(state.seed);
// ...draw numbers...
return { ...next, seed: rng.state };
```

The same state plus the same action always produces the same next state. Tests rely on it, and ESLint enforces it: `Math.random` and `Date.now` are banned inside `src/engine/`. The only `Math.random` in the codebase is `newSeed()` in the UI, which picks the seed for a fresh game.

## The economics lives in small pure modules

Each engine folder separates the model from the game loop:

| Folder  | Model module    | What it knows                                                                |
| ------- | --------------- | ---------------------------------------------------------------------------- |
| trade   | `production.ts` | PPFs, opportunity cost, absolute and comparative advantage, autarky optimum  |
| nash    | `payoffs.ts`    | Best responses, pure and 2x2 mixed equilibria, dominance, social optimum     |
| market  | `curves.ts`     | Step supply and demand from reservation prices, equilibrium range, shortages |
| commons | `resource.ts`   | Logistic regrowth with depensation, MSY, sustainable harvest                 |
| factory | `economics.ts`  | Quadratic costs, marginal damage, private and social optima, Pigouvian tax   |

These double as a reference implementation for teachers who want to check the numbers.

## AI classmates

AI behaviour is written as small, named personalities rather than one tuned policy, because students should be able to name what their opponent was doing once it is revealed. Each personality is a few lines in the reducer's file and has a one-line description shown on the results screen.

## UI

- `src/ui/components` is a small design system (buttons, panels, steppers, chat, lesson cards).
- `src/ui/art` holds the SVG characters and scenes. No image assets ship; everything is vector and themed by CSS variables.
- `src/ui/charts/XYChart.tsx` is a single dependency-free chart used for every plot: lines, step curves, dots, bars, reference lines and shaded bands, with hover readouts and a table view.
- Games are lazy-loaded, so the home screen only downloads what it needs.
- Routing is hash-based (`#/market`) so the static build works on any host.

## Adding a game

1. Add `src/engine/<name>/` with a model module, an `engine.ts` reducer, a test file and an `index.ts` barrel. Export it from `src/engine/index.ts`.
2. Add `src/games/<name>/<Name>Game.tsx` with a default export that takes `GameProps`.
3. Register it in `src/games/registry.ts` with a mascot, accent colors and concepts.
4. Add a guide entry in `src/ui/TeacherGuide.tsx`.
