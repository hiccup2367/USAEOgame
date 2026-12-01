# Contributing

Thanks for helping. A few ground rules keep the project easy to trust in a classroom.

## Setup

```bash
npm install
npm run dev
```

Node 20 or newer. The version CI uses is in `.nvmrc`.

## Before you open a pull request

```bash
npm run check
```

That runs the typecheck, lint, tests and a production build. CI runs the same thing plus a Prettier check (`npm run format` fixes formatting).

## Rules for engine code

- Engines in `src/engine/` stay pure. No React, no DOM, no `Math.random`, no `Date.now`. Use the seeded `Rng` from `core/rng.ts`.
- Every new rule or AI behaviour gets a test. Prefer tests that check an economic property ("a Pigouvian tax makes the private optimum equal the social one") over tests that pin exact numbers.
- Keep state plain and serializable.

## Rules for UI code

- Use the components in `src/ui/components` and the tokens in `src/ui/styles.css` before adding new styles.
- Charts go through `XYChart` and use the colors in `src/ui/charts/scale.ts` in order.
- Keep copy short, plain and in sentence case. Explain what happened and what to do next.
- New characters must be original designs.
