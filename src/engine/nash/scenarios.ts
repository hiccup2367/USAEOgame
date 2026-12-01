import type { NormalFormGame } from './payoffs';

export interface Scenario extends NormalFormGame {
  readonly id: string;
  readonly title: string;
  readonly story: string;
  readonly roles: readonly [string, string];
  /** Emoji per action, same order as `actions`. */
  readonly icons: readonly string[];
  /** The action that is best for the pair. Used by AI and chat. */
  readonly cooperate: number;
  /** The tempting, individually safe action. */
  readonly defect: number;
  readonly lesson: string;
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'price-war',
    title: 'Bakery price war',
    story:
      'Two bakeries sit on the same street. Each morning, both owners secretly pick a price for their croissants. A low price steals the other shop’s customers, but if both go low, both earn less.',
    roles: ['Your bakery', 'Rival bakery'],
    actions: [
      ['Keep prices high', 'Cut prices'],
      ['Keep prices high', 'Cut prices'],
    ],
    icons: ['💰', '✂️'],
    payoffs: [
      [
        [6, 6],
        [1, 8],
      ],
      [
        [8, 1],
        [3, 3],
      ],
    ],
    cooperate: 0,
    defect: 1,
    lesson:
      'This is a prisoner’s dilemma. Cutting prices is a dominant strategy, so both cut, even though both would earn more by keeping prices high.',
  },
  {
    id: 'ad-battle',
    title: 'Bubble tea ad battle',
    story:
      'Two bubble tea shops can each buy a billboard. Ads mostly steal customers from each other, so if both advertise, the money is wasted.',
    roles: ['Your shop', 'Rival shop'],
    actions: [
      ['Skip the ads', 'Buy a billboard'],
      ['Skip the ads', 'Buy a billboard'],
    ],
    icons: ['🧋', '📣'],
    payoffs: [
      [
        [5, 5],
        [1, 7],
      ],
      [
        [7, 1],
        [2, 2],
      ],
    ],
    cooperate: 0,
    defect: 1,
    lesson:
      'Advertising is dominant for each shop, so the equilibrium is both advertising. Together they would be better off with no ads at all.',
  },
  {
    id: 'study-group',
    title: 'Study group stag hunt',
    story:
      'Exam week. You and a classmate can study together, which works brilliantly if you both show up, or study alone, which is safe but slower.',
    roles: ['You', 'Classmate'],
    actions: [
      ['Study together', 'Study alone'],
      ['Study together', 'Study alone'],
    ],
    icons: ['📚', '🎧'],
    payoffs: [
      [
        [5, 5],
        [0, 3],
      ],
      [
        [3, 0],
        [3, 3],
      ],
    ],
    cooperate: 0,
    defect: 1,
    lesson:
      'A coordination game with two equilibria. Studying together is best for both, but studying alone is the safe bet if you are unsure the other will show up. Trust decides which equilibrium you land in.',
  },
];

export const findScenario = (id: string): Scenario =>
  SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0]!;
