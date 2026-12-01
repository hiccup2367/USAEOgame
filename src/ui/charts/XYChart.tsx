import { useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { niceTicks } from './scale';

/**
 * Small, dependency-free SVG chart that covers every plot in the app: lines,
 * step curves (pass step points as a line), dots and bars, plus shaded bands
 * and reference lines. Hovering shows a crosshair tooltip; a table view is
 * always one click away for screen readers and colorblind readers.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Series {
  readonly id: string;
  readonly label: string;
  readonly color: string;
  readonly points: readonly Point[];
  readonly kind?: 'line' | 'dots' | 'bars';
  readonly dashed?: boolean;
}

export interface Band {
  readonly axis: 'x' | 'y';
  readonly from: number;
  readonly to: number;
  readonly label?: string;
  readonly color: string;
}

export interface RefLine {
  readonly axis: 'x' | 'y';
  readonly value: number;
  readonly label?: string;
  readonly color?: string;
}

export interface XYChartProps {
  readonly title: string;
  readonly series: readonly Series[];
  readonly xDomain: readonly [number, number];
  readonly yDomain: readonly [number, number];
  readonly xLabel?: string;
  readonly yLabel?: string;
  readonly bands?: readonly Band[];
  readonly refs?: readonly RefLine[];
  readonly formatX?: (x: number) => string;
  readonly formatY?: (y: number) => string;
  /** Use whole-number x ticks (rounds, quantities). */
  readonly integerX?: boolean;
  readonly height?: number;
  readonly footer?: ReactNode;
}

const W = 560;
const M = { top: 14, right: 18, bottom: 44, left: 52 };

const defaultFmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function XYChart({
  title,
  series,
  xDomain,
  yDomain,
  xLabel,
  yLabel,
  bands = [],
  refs = [],
  formatX = defaultFmt,
  formatY = defaultFmt,
  integerX,
  height = 280,
  footer,
}: XYChartProps) {
  const H = height;
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const [x0, x1] = xDomain;
  const [y0, y1] = yDomain;
  const sx = (x: number) => M.left + ((x - x0) / (x1 - x0 || 1)) * iw;
  const sy = (y: number) => M.top + ih - ((y - y0) / (y1 - y0 || 1)) * ih;
  const titleId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const xTicks = useMemo(() => {
    const t = niceTicks(x0, x1, 6);
    return integerX ? t.filter((v) => Number.isInteger(v)) : t;
  }, [x0, x1, integerX]);
  const yTicks = useMemo(() => niceTicks(y0, y1, 5), [y0, y1]);

  const barSeries = series.filter((s) => s.kind === 'bars');
  const barSlot = barSeries.length ? (iw / Math.max(1, x1 - x0)) * 0.7 : 0;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    if (px < M.left || px > W - M.right) return setHoverX(null);
    setHoverX(x0 + ((px - M.left) / iw) * (x1 - x0));
  };

  /** For each series, the point that best describes the hovered x. */
  const readout =
    hoverX === null
      ? []
      : series.flatMap((s) => {
          if (s.points.length === 0) return [];
          let best = s.points[0]!;
          for (const p of s.points)
            if (Math.abs(p.x - hoverX) < Math.abs(best.x - hoverX)) best = p;
          if (Math.abs(best.x - hoverX) > (x1 - x0) / 8) return [];
          return [{ s, p: best }];
        });

  const tipX = hoverX === null ? 0 : readout[0] ? sx(readout[0].p.x) : sx(hoverX);

  return (
    <figure style={{ margin: 0 }}>
      <figcaption id={titleId} className="panel__title" style={{ fontSize: 'var(--step-0)' }}>
        {title}
      </figcaption>
      {series.length > 1 ? (
        <div className="legend" aria-hidden="true">
          {series.map((s) => (
            <span key={s.id}>
              <span
                className={`legend__swatch ${s.kind === 'dots' ? 'legend__swatch--dot' : ''} ${s.dashed ? 'legend__swatch--dashed' : ''}`}
                style={{ background: s.color, color: s.color }}
              />
              {s.label}
            </span>
          ))}
        </div>
      ) : null}
      <div className="chart-wrap">
        <svg
          ref={svgRef}
          className="chart"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby={titleId}
          onPointerMove={onMove}
          onPointerLeave={() => setHoverX(null)}
        >
          {/* bands */}
          {bands.map((b, i) =>
            b.axis === 'y' ? (
              <g key={`b${i}`}>
                <rect
                  x={M.left}
                  width={iw}
                  y={sy(b.to)}
                  height={Math.max(2, sy(b.from) - sy(b.to))}
                  fill={b.color}
                />
                {b.label ? (
                  <text
                    x={W - M.right - 4}
                    y={sy(b.to) - 4}
                    textAnchor="end"
                    className="chart__tick"
                  >
                    {b.label}
                  </text>
                ) : null}
              </g>
            ) : (
              <g key={`b${i}`}>
                <rect
                  y={M.top}
                  height={ih}
                  x={sx(b.from)}
                  width={Math.max(2, sx(b.to) - sx(b.from))}
                  fill={b.color}
                />
                {b.label ? (
                  <text x={sx(b.from) + 4} y={M.top + 12} className="chart__tick">
                    {b.label}
                  </text>
                ) : null}
              </g>
            ),
          )}
          {/* grid + axes */}
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line className="chart__grid" x1={M.left} x2={W - M.right} y1={sy(t)} y2={sy(t)} />
              <text
                className="chart__tick"
                x={M.left - 8}
                y={sy(t)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatY(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text
              key={`x${t}`}
              className="chart__tick"
              x={sx(t)}
              y={M.top + ih + 16}
              textAnchor="middle"
            >
              {formatX(t)}
            </text>
          ))}
          <line
            className="chart__axis"
            x1={M.left}
            x2={W - M.right}
            y1={M.top + ih}
            y2={M.top + ih}
          />
          <line className="chart__axis" x1={M.left} x2={M.left} y1={M.top} y2={M.top + ih} />
          {xLabel ? (
            <text className="chart__label" x={M.left + iw / 2} y={H - 6} textAnchor="middle">
              {xLabel}
            </text>
          ) : null}
          {yLabel ? (
            <text
              className="chart__label"
              transform={`translate(14 ${M.top + ih / 2}) rotate(-90)`}
              textAnchor="middle"
            >
              {yLabel}
            </text>
          ) : null}
          {/* bars */}
          {barSeries.map((s, si) =>
            s.points.map((p) => {
              const w = barSlot / barSeries.length;
              const x = sx(p.x) - barSlot / 2 + si * w + 1;
              const top = sy(Math.max(p.y, y0));
              const base = sy(y0);
              const h = Math.max(0, base - top);
              return (
                <path
                  key={`${s.id}-${p.x}`}
                  d={`M${x} ${base} V${top + Math.min(4, h)} Q${x} ${top} ${x + 4} ${top} H${x + w - 6} Q${x + w - 2} ${top} ${x + w - 2} ${top + Math.min(4, h)} V${base} Z`}
                  fill={s.color}
                />
              );
            }),
          )}
          {/* refs */}
          {refs.map((r, i) => {
            const c = r.color ?? '#5d5683';
            return r.axis === 'y' ? (
              <g key={`r${i}`}>
                <line
                  x1={M.left}
                  x2={W - M.right}
                  y1={sy(r.value)}
                  y2={sy(r.value)}
                  stroke={c}
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
                {r.label ? (
                  <text
                    x={M.left + 6}
                    y={sy(r.value) - 5}
                    className="chart__tick"
                    style={{ fill: c }}
                  >
                    {r.label}
                  </text>
                ) : null}
              </g>
            ) : (
              <g key={`r${i}`}>
                <line
                  y1={M.top}
                  y2={M.top + ih}
                  x1={sx(r.value)}
                  x2={sx(r.value)}
                  stroke={c}
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
                {r.label ? (
                  <text
                    x={sx(r.value) + 5}
                    y={M.top + 12}
                    className="chart__tick"
                    style={{ fill: c }}
                  >
                    {r.label}
                  </text>
                ) : null}
              </g>
            );
          })}
          {/* lines and dots */}
          {series
            .filter((s) => s.kind !== 'bars')
            .map((s) =>
              s.kind === 'dots' ? (
                <g key={s.id}>
                  {s.points.map((p, i) => (
                    <circle
                      key={i}
                      cx={sx(p.x)}
                      cy={sy(p.y)}
                      r="5"
                      fill={s.color}
                      stroke="#fff"
                      strokeWidth="2"
                    />
                  ))}
                </g>
              ) : (
                <polyline
                  key={s.id}
                  points={s.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={s.dashed ? '7 5' : undefined}
                />
              ),
            )}
          {/* hover */}
          {hoverX !== null && readout.length > 0 ? (
            <g pointerEvents="none">
              <line
                x1={tipX}
                x2={tipX}
                y1={M.top}
                y2={M.top + ih}
                stroke="#2a2250"
                strokeWidth="1"
                opacity="0.4"
              />
              {readout
                .filter((r) => r.s.kind !== 'bars')
                .map((r) => (
                  <circle
                    key={r.s.id}
                    cx={sx(r.p.x)}
                    cy={sy(r.p.y)}
                    r="6"
                    fill={r.s.color}
                    stroke="#fff"
                    strokeWidth="2"
                  />
                ))}
            </g>
          ) : null}
          {/* transparent hit area */}
          <rect x={M.left} y={M.top} width={iw} height={ih} fill="transparent" />
        </svg>
        {hoverX !== null && readout.length > 0 ? (
          <div
            className="chart-tip"
            style={{ left: `${(tipX / W) * 100}%`, top: `${(M.top / H) * 100}%` }}
            aria-hidden="true"
          >
            <div style={{ fontWeight: 800 }}>
              {xLabel ? `${xLabel}: ` : ''}
              {formatX(readout[0]!.p.x)}
            </div>
            {readout.map((r) => (
              <div key={r.s.id}>
                <span
                  className="legend__swatch legend__swatch--dot"
                  style={{ background: r.s.color }}
                />
                {r.s.label}: <strong>{formatY(r.p.y)}</strong>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {footer}
      <details className="small" style={{ marginTop: 6 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Show as table</summary>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Series</th>
                <th>{xLabel ?? 'x'}</th>
                <th className="num">{yLabel ?? 'y'}</th>
              </tr>
            </thead>
            <tbody>
              {series.flatMap((s) =>
                s.points.map((p, i) => (
                  <tr key={`${s.id}-${i}`}>
                    <td>{s.label}</td>
                    <td>{formatX(p.x)}</td>
                    <td className="num">{formatY(p.y)}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
