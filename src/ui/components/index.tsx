import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { ChatLine, Species } from '@/engine';
import { Chibi } from '../art/Chibi';

// ---------------------------------------------------------------- Button

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'small' | 'normal' | 'big';
};

export function Button({
  variant = 'primary',
  size = 'normal',
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const cls = [
    'btn',
    variant !== 'primary' && `btn--${variant}`,
    size !== 'normal' && `btn--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return <button type={type} className={cls} {...rest} />;
}

// ---------------------------------------------------------------- Panel

export function Panel({
  title,
  tint,
  className,
  children,
  actions,
}: {
  title?: ReactNode;
  tint?: boolean;
  className?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className={`panel ${tint ? 'panel--tint' : ''} ${className ?? ''}`}>
      {title || actions ? (
        <div className="row row--between" style={{ marginBottom: 12 }}>
          {title ? (
            <h2 className="panel__title" style={{ margin: 0 }}>
              {title}
            </h2>
          ) : (
            <span />
          )}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- Stepper

export function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label: string;
  disabled?: boolean;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - step))}
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(clamp(v));
        }}
      />
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + step))}
      >
        +
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Segmented

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      {children}
      {hint ? <span className="small muted">{hint}</span> : null}
    </div>
  );
}

// ---------------------------------------------------------------- small bits

export function Chip({
  tone,
  children,
}: {
  tone?: 'accent' | 'good' | 'bad' | undefined;
  children: ReactNode;
}) {
  return <span className={`chip ${tone ? `chip--${tone}` : ''}`}>{children}</span>;
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="stat">
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
      {hint ? <div className="small muted">{hint}</div> : null}
    </div>
  );
}

export function RoundTrack({
  total,
  current,
  label = 'Round',
}: {
  total: number;
  current: number;
  label?: string;
}) {
  return (
    <div className="row" style={{ gap: 10 }}>
      <span className="small" style={{ fontWeight: 800 }}>
        {label} {Math.min(current + 1, total)} of {total}
      </span>
      <div className="track" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`track__dot ${i < current ? 'track__dot--done' : ''} ${i === current ? 'track__dot--now' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}

export function Callout({ children }: { children: ReactNode }) {
  return <div className="callout">{children}</div>;
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice" role="status">
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- Chat

export function ChatLog({
  lines,
  you,
  speciesOf,
}: {
  lines: readonly ChatLine[];
  you: { name: string; species: Species };
  speciesOf: (name: string) => Species | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  return (
    <div className="chat" ref={ref} aria-live="polite">
      {lines.map((l, i) => {
        const mine = l.from === 'You';
        const species = mine ? you.species : speciesOf(l.from);
        return (
          <div key={i} className={`bubble ${mine ? 'bubble--you' : ''}`}>
            {species ? (
              <Chibi species={species} mood={l.mood ?? (mine ? 'happy' : 'neutral')} size={34} />
            ) : (
              <span aria-hidden="true" style={{ fontSize: 28 }}>
                🦉
              </span>
            )}
            <div className="bubble__body">
              <span className="bubble__name">{mine ? you.name : l.from}</span>
              {l.text}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- Lesson

export function Lesson({
  title = 'What just happened',
  terms,
  children,
}: {
  title?: string;
  terms: readonly { term: string; def: ReactNode }[];
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section className="lesson" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
      <dl>
        {terms.map((t) => (
          <div key={t.term} style={{ display: 'contents' }}>
            <dt>{t.term}</dt>
            <dd>{t.def}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ---------------------------------------------------------------- Game shell

export function GameShell({
  accent,
  accentDeep,
  title,
  right,
  onExit,
  children,
}: {
  accent: string;
  accentDeep: string;
  title: string;
  right?: ReactNode;
  onExit: () => void;
  children: ReactNode;
}) {
  const style = { '--accent': accent, '--accent-deep': accentDeep } as CSSProperties;
  return (
    <div style={style}>
      <header className="topbar">
        <Button variant="secondary" size="small" onClick={onExit}>
          ← All games
        </Button>
        <h1 className="topbar__title">{title}</h1>
        {right}
      </header>
      {children}
    </div>
  );
}
