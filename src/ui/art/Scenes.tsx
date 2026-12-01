import { memo } from 'react';

const INK = '#2a2250';
const SLOTS = 20;

/** Deterministic scatter so fish and trees do not jump around between renders. */
const scatter = Array.from({ length: SLOTS }, (_, i) => {
  const a = (i * 137.508 * Math.PI) / 180;
  const r = Math.sqrt((i + 0.5) / SLOTS);
  return { x: 200 + Math.cos(a) * r * 150, y: 82 + Math.sin(a) * r * 48, flip: i % 3 === 0 };
});

const forestSlots = Array.from({ length: SLOTS }, (_, i) => ({
  x: 22 + (i % 10) * 39 + (Math.floor(i / 10) % 2) * 18,
  y: i < 10 ? 92 : 140,
}));

function Fish({ x, y, flip, hue }: { x: number; y: number; flip: boolean; hue: number }) {
  const fill = ['#ff9f5a', '#ff8fb8', '#ffdc73'][hue % 3];
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <path
        d="M8 0 L16 -7 L16 7 Z"
        fill={fill}
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <ellipse cx="0" cy="0" rx="11" ry="7" fill={fill} stroke={INK} strokeWidth="2" />
      <circle cx="-5" cy="-1.5" r="1.8" fill={INK} />
    </g>
  );
}

function Tree({ x, y, alive }: { x: number; y: number; alive: boolean }) {
  if (!alive) {
    return (
      <g transform={`translate(${x} ${y})`}>
        <rect
          x="-7"
          y="-8"
          width="14"
          height="10"
          rx="2"
          fill="#b98a5e"
          stroke={INK}
          strokeWidth="2"
        />
        <ellipse cx="0" cy="-8" rx="7" ry="2.5" fill="#e8c9a0" stroke={INK} strokeWidth="1.5" />
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x="-4"
        y="-14"
        width="8"
        height="16"
        rx="2"
        fill="#b98a5e"
        stroke={INK}
        strokeWidth="2"
      />
      <circle cx="0" cy="-30" r="17" fill="#5ccaa8" stroke={INK} strokeWidth="2.5" />
      <circle cx="-6" cy="-35" r="5" fill="#8ee8c9" />
    </g>
  );
}

function ResourceSceneImpl({
  theme,
  stock,
  capacity,
}: {
  theme: 'fishery' | 'forest';
  stock: number;
  capacity: number;
}) {
  const n = Math.round((Math.max(0, stock) / capacity) * SLOTS);
  const label = `${theme === 'fishery' ? 'Pond' : 'Forest'} at ${Math.round((stock / capacity) * 100)} percent of capacity`;
  if (theme === 'forest') {
    return (
      <svg
        viewBox="0 0 400 160"
        width="100%"
        role="img"
        aria-label={label}
        style={{ display: 'block' }}
      >
        <rect
          x="2"
          y="60"
          width="396"
          height="96"
          rx="24"
          fill="#c7efb0"
          stroke={INK}
          strokeWidth="2.5"
        />
        {forestSlots.map((s, i) => (
          <Tree key={i} x={s.x} y={s.y} alive={i < n} />
        ))}
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 400 160"
      width="100%"
      role="img"
      aria-label={label}
      style={{ display: 'block' }}
    >
      <ellipse cx="200" cy="84" rx="192" ry="70" fill="#a8dcff" stroke={INK} strokeWidth="2.5" />
      <ellipse cx="200" cy="90" rx="160" ry="50" fill="#8fcbff" />
      <g fill="#7fe0c2" stroke={INK} strokeWidth="2">
        <path d="M40 70 a14 9 0 1 1 1 0 l8 -6 z" />
        <path d="M352 110 a12 8 0 1 1 1 0 l7 -5 z" />
      </g>
      <circle cx="47" cy="64" r="4" fill="#ff8fb8" />
      {scatter.slice(0, n).map((s, i) => (
        <Fish key={i} x={s.x} y={s.y} flip={s.flip} hue={i} />
      ))}
      {n === 0 ? (
        <text x="200" y="90" textAnchor="middle" fontWeight="800" fill={INK}>
          …empty
        </text>
      ) : null}
    </svg>
  );
}

export const ResourceScene = memo(ResourceSceneImpl);

// ---------------------------------------------------------------- factory town

export interface FactorySprite {
  readonly name: string;
  readonly pollution: number;
  readonly tech: 0 | 1 | 2;
  readonly isPlayer: boolean;
}

function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i]! - v) * t)).join(',')})`;
}

function FactoryTownImpl({
  factories,
  smog,
}: {
  factories: readonly FactorySprite[];
  smog: number;
}) {
  const s = Math.max(0, Math.min(1, smog));
  const w = 400 / factories.length;
  return (
    <svg
      viewBox="0 0 400 180"
      width="100%"
      role="img"
      aria-label={`Factory town, smog level ${Math.round(s * 100)} percent`}
      style={{ display: 'block', borderRadius: 20 }}
    >
      <rect width="400" height="180" fill={mix('#cfe6ff', '#a9a2b8', s)} />
      <circle
        cx="350"
        cy="34"
        r="18"
        fill={mix('#ffdc73', '#d9d0b0', s)}
        stroke={INK}
        strokeWidth="2"
      />
      <rect y="150" width="400" height="30" fill={mix('#7fe0c2', '#9b9b86', s)} />
      {factories.map((f, i) => {
        const x = i * w + w / 2;
        const puffs = Math.min(5, Math.ceil(f.pollution / 2.4));
        const body = f.isPlayer ? '#ffdc73' : ['#ff8fb8', '#8fb8ff', '#b49cff', '#7fe0c2'][i % 4]!;
        return (
          <g key={f.name} transform={`translate(${x - 30} 0)`}>
            {Array.from({ length: puffs }, (_, k) => (
              <circle
                key={k}
                cx={46 + k * 5 + (k % 2) * 4}
                cy={78 - k * 14}
                r={7 + k * 2}
                fill={mix('#f4f4f8', '#6f6a80', Math.min(1, 0.25 + s * 0.8))}
                opacity={0.85 - k * 0.1}
                className="puff"
              />
            ))}
            <rect
              x="40"
              y="84"
              width="12"
              height="30"
              fill="#c9c3dc"
              stroke={INK}
              strokeWidth="2"
            />
            <path
              d="M6 150 V108 L20 98 V108 L34 98 V108 L48 98 V112 H56 V150 Z"
              fill={body}
              stroke={INK}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <rect
              x="14"
              y="122"
              width="10"
              height="10"
              rx="2"
              fill="#fff"
              stroke={INK}
              strokeWidth="1.5"
            />
            <rect
              x="32"
              y="122"
              width="10"
              height="10"
              rx="2"
              fill="#fff"
              stroke={INK}
              strokeWidth="1.5"
            />
            {f.tech > 0 ? (
              <text x="31" y="146" fontSize="14" textAnchor="middle" aria-hidden="true">
                {f.tech === 1 ? '🌱' : '🌳'}
              </text>
            ) : null}
            {f.isPlayer ? (
              <text x="31" y="170" fontSize="11" fontWeight="800" textAnchor="middle" fill={INK}>
                You
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export const FactoryTown = memo(FactoryTownImpl);
