import { memo } from 'react';
import { SPECIES_LABEL } from './species';
import type { Mood, Species } from '@/engine';

/**
 * Original chibi mascots, drawn in SVG so they scale crisply, theme with CSS,
 * and ship with zero image assets. Every character shares one skeleton (big
 * head, tiny body, blush) and swaps ears, colors, and face details.
 */

const INK = '#2a2250';

interface Look {
  fill: string;
  belly: string;
  eyes: { lx: number; rx: number; y: number };
}

const LOOKS: Record<Species, Look> = {
  bunny: { fill: '#fff7fa', belly: '#ffe3ec', eyes: { lx: 44, rx: 76, y: 72 } },
  cat: { fill: '#ffd9a8', belly: '#fff0dc', eyes: { lx: 44, rx: 76, y: 72 } },
  bear: { fill: '#d6a274', belly: '#f3dcc2', eyes: { lx: 44, rx: 76, y: 70 } },
  frog: { fill: '#9be29b', belly: '#dcf7d2', eyes: { lx: 40, rx: 80, y: 34 } },
  penguin: { fill: '#5b6b8c', belly: '#ffffff', eyes: { lx: 46, rx: 74, y: 72 } },
  fox: { fill: '#ff9f5a', belly: '#fff4ea', eyes: { lx: 44, rx: 76, y: 71 } },
  chick: { fill: '#ffe066', belly: '#fff3b8', eyes: { lx: 45, rx: 75, y: 72 } },
  panda: { fill: '#ffffff', belly: '#f1effa', eyes: { lx: 44, rx: 76, y: 72 } },
};

function Ears({ species, fill }: { species: Species; fill: string }) {
  const s = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const };
  switch (species) {
    case 'bunny':
      return (
        <g>
          <ellipse
            cx="44"
            cy="22"
            rx="10"
            ry="26"
            fill={fill}
            transform="rotate(-12 44 44)"
            {...s}
          />
          <ellipse cx="44" cy="24" rx="4.5" ry="16" fill="#ffb3cc" transform="rotate(-12 44 44)" />
          <ellipse
            cx="76"
            cy="22"
            rx="10"
            ry="26"
            fill={fill}
            transform="rotate(12 76 44)"
            {...s}
          />
          <ellipse cx="76" cy="24" rx="4.5" ry="16" fill="#ffb3cc" transform="rotate(12 76 44)" />
        </g>
      );
    case 'cat':
    case 'fox': {
      const inner = species === 'cat' ? '#ffb3cc' : '#fff4ea';
      return (
        <g>
          <path d="M22 54 L28 14 L54 32 Z" fill={fill} {...s} />
          <path d="M29 44 L32 24 L45 34 Z" fill={inner} />
          <path d="M98 54 L92 14 L66 32 Z" fill={fill} {...s} />
          <path d="M91 44 L88 24 L75 34 Z" fill={inner} />
        </g>
      );
    }
    case 'bear':
    case 'panda': {
      const ear = species === 'panda' ? '#4a4170' : fill;
      const inner = species === 'panda' ? '#6c6494' : '#f0c9a0';
      return (
        <g>
          <circle cx="28" cy="32" r="13" fill={ear} {...s} />
          <circle cx="28" cy="32" r="6.5" fill={inner} />
          <circle cx="92" cy="32" r="13" fill={ear} {...s} />
          <circle cx="92" cy="32" r="6.5" fill={inner} />
        </g>
      );
    }
    case 'frog':
      return (
        <g>
          <circle cx="40" cy="34" r="17" fill={fill} {...s} />
          <circle cx="80" cy="34" r="17" fill={fill} {...s} />
        </g>
      );
    case 'chick':
      return (
        <path
          d="M54 28 Q52 12 60 18 Q62 6 68 20 Q74 12 70 28"
          fill={fill}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      );
    case 'penguin':
      return null;
  }
}

function FaceDecor({ species }: { species: Species }) {
  switch (species) {
    case 'penguin':
      return <ellipse cx="60" cy="78" rx="31" ry="26" fill="#ffffff" />;
    case 'fox':
      return <path d="M30 84 Q60 64 90 84 Q86 104 60 106 Q34 104 30 84 Z" fill="#fff4ea" />;
    case 'bear':
      return <ellipse cx="60" cy="88" rx="14" ry="10" fill="#f3dcc2" />;
    case 'panda':
      return (
        <g fill="#c4bee0">
          <ellipse cx="42" cy="74" rx="11" ry="13" transform="rotate(25 42 74)" />
          <ellipse cx="78" cy="74" rx="11" ry="13" transform="rotate(-25 78 74)" />
        </g>
      );
    case 'cat':
      return (
        <g stroke="#e8a35f" strokeWidth="3" strokeLinecap="round">
          <path d="M54 30 L55 38" />
          <path d="M60 28 L60 37" />
          <path d="M66 30 L65 38" />
        </g>
      );
    default:
      return null;
  }
}

function Eyes({ mood, lx, rx, y }: { mood: Mood; lx: number; rx: number; y: number }) {
  if (mood === 'happy') {
    return (
      <g fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round">
        <path d={`M${lx - 6} ${y + 2} Q${lx} ${y - 7} ${lx + 6} ${y + 2}`} />
        <path d={`M${rx - 6} ${y + 2} Q${rx} ${y - 7} ${rx + 6} ${y + 2}`} />
      </g>
    );
  }
  if (mood === 'smug') {
    return (
      <g fill={INK} stroke={INK} strokeWidth="2.5" strokeLinecap="round">
        <path d={`M${lx - 7} ${y - 1} L${lx + 7} ${y - 1}`} />
        <path d={`M${lx - 6} ${y - 1} Q${lx} ${y + 8} ${lx + 6} ${y - 1} Z`} />
        <path d={`M${rx - 7} ${y - 1} L${rx + 7} ${y - 1}`} />
        <path d={`M${rx - 6} ${y - 1} Q${rx} ${y + 8} ${rx + 6} ${y - 1} Z`} />
      </g>
    );
  }
  const ry = mood === 'surprised' ? 8.5 : 7.5;
  const eye = (cx: number) => (
    <g key={cx}>
      <ellipse cx={cx} cy={y} rx="6" ry={ry} fill={INK} />
      <circle cx={cx + 2} cy={y - 3} r="2.4" fill="#fff" />
      <circle cx={cx - 2} cy={y + 3} r="1.1" fill="#fff" />
    </g>
  );
  const brows =
    mood === 'worried' || mood === 'sad' ? (
      <g stroke={INK} strokeWidth="2.5" strokeLinecap="round">
        <path d={`M${lx - 7} ${y - 11} L${lx + 5} ${y - 15}`} />
        <path d={`M${rx - 5} ${y - 15} L${rx + 7} ${y - 11}`} />
      </g>
    ) : null;
  return (
    <g>
      {brows}
      {eye(lx)}
      {eye(rx)}
      {mood === 'sad' ? (
        <path
          d={`M${lx - 4} ${y + 10} q-3 6 0 8 q3 -2 0 -8 z`}
          fill="#8fd3ff"
          stroke={INK}
          strokeWidth="1.5"
        />
      ) : null}
    </g>
  );
}

function Mouth({ mood, species }: { mood: Mood; species: Species }) {
  const beak = species === 'penguin' || species === 'chick';
  const y = beak ? 92 : 87;
  const line = { fill: 'none', stroke: INK, strokeWidth: 2.5, strokeLinecap: 'round' as const };
  const mouth = (() => {
    switch (mood) {
      case 'happy':
        return (
          <path
            d={`M52 ${y - 2} Q60 ${y + 11} 68 ${y - 2} Z`}
            fill="#e0607e"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        );
      case 'neutral':
        return <path d={`M54 ${y} Q57 ${y + 4} 60 ${y} Q63 ${y + 4} 66 ${y}`} {...line} />;
      case 'worried':
        return (
          <path d={`M53 ${y + 3} Q56.5 ${y} 60 ${y + 3} Q63.5 ${y + 6} 67 ${y + 3}`} {...line} />
        );
      case 'sad':
        return <path d={`M53 ${y + 5} Q60 ${y - 2} 67 ${y + 5}`} {...line} />;
      case 'smug':
        return <path d={`M54 ${y + 2} Q62 ${y + 6} 68 ${y - 2}`} {...line} />;
      case 'surprised':
        return <ellipse cx="60" cy={y + 3} rx="4" ry="5" fill={INK} />;
    }
  })();
  return (
    <g>
      {species === 'bear' || species === 'panda' || species === 'cat' || species === 'fox' ? (
        <ellipse cx="60" cy="81" rx="4" ry="3" fill={INK} />
      ) : null}
      {beak ? (
        <path
          d="M53 81 L67 81 L60 89 Z"
          fill="#ffb547"
          stroke={INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      ) : null}
      {mouth}
    </g>
  );
}

export interface ChibiProps {
  species: Species;
  mood?: Mood | undefined;
  /** Width in pixels. Height follows the 4:5 aspect ratio. */
  size?: number | undefined;
  /** An emoji the character holds in its paw. */
  holding?: string | undefined;
  /** Gentle idle animation. */
  bob?: boolean | undefined;
  /** Change this value to play a one-off hop. */
  hopKey?: string | number | undefined;
  label?: string | undefined;
  className?: string | undefined;
}

function ChibiImpl({
  species,
  mood = 'neutral',
  size = 96,
  holding,
  bob,
  hopKey,
  label,
  className,
}: ChibiProps) {
  const look = LOOKS[species];
  const anim = hopKey !== undefined ? 'chibi--hop' : bob ? 'chibi--bob' : '';
  const s = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const };
  return (
    <svg
      key={hopKey}
      className={`chibi ${anim} ${className ?? ''}`}
      width={size}
      height={size * 1.25}
      viewBox="0 0 120 150"
      role="img"
      aria-label={label ?? `${SPECIES_LABEL[species]}, feeling ${mood}`}
    >
      <ellipse cx="60" cy="145" rx="30" ry="4" fill={INK} opacity="0.12" />
      {/* body */}
      <ellipse cx="46" cy="140" rx="9" ry="6" fill={look.fill} {...s} />
      <ellipse cx="74" cy="140" rx="9" ry="6" fill={look.fill} {...s} />
      <ellipse cx="60" cy="122" rx="25" ry="20" fill={look.fill} {...s} />
      <ellipse cx="60" cy="126" rx="14" ry="12" fill={look.belly} />
      <ellipse
        cx="35"
        cy="120"
        rx="7"
        ry="10"
        fill={look.fill}
        transform="rotate(25 35 120)"
        {...s}
      />
      <ellipse
        cx="85"
        cy="120"
        rx="7"
        ry="10"
        fill={look.fill}
        transform="rotate(-25 85 120)"
        {...s}
      />
      {/* head */}
      <Ears species={species} fill={look.fill} />
      <circle cx="60" cy="66" r="42" fill={look.fill} {...s} />
      {species === 'frog' ? (
        <g>
          <circle cx="40" cy="34" r="14" fill={look.fill} />
          <circle cx="80" cy="34" r="14" fill={look.fill} />
        </g>
      ) : null}
      <FaceDecor species={species} />
      <ellipse cx="35" cy="86" rx="7" ry="4" fill="#ff8fb0" opacity="0.6" />
      <ellipse cx="85" cy="86" rx="7" ry="4" fill="#ff8fb0" opacity="0.6" />
      <Eyes mood={mood} {...look.eyes} />
      <Mouth mood={mood} species={species} />
      {holding ? (
        <text
          x="92"
          y="128"
          fontSize="26"
          textAnchor="middle"
          dominantBaseline="middle"
          aria-hidden="true"
        >
          {holding}
        </text>
      ) : null}
    </svg>
  );
}

export const Chibi = memo(ChibiImpl);
