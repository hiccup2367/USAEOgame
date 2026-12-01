/**
 * Public surface of the simulation layer. The UI imports from here only.
 * Every module below is pure TypeScript with no DOM or React dependency, so
 * the same code can run in a browser, a Node test, or a future game server.
 */
export * as core from './core/math';
export * from './core/rng';
export * from './core/types';
export * as trade from './trade';
export * as nash from './nash';
export * as market from './market';
export * as commons from './commons';
export * as factory from './factory';
