/** Round, human-friendly axis ticks between min and max. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (max <= min) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.ceil(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** Validated categorical chart colors, in fixed order (see docs/DESIGN.md). */
export const SERIES = {
  blue: '#3e7fe6',
  pink: '#e5508c',
  grape: '#7a5ad8',
  mint: '#1f9e7a',
  gold: '#b07a0a',
} as const;
