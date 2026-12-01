/** Display helpers. Locale-aware, sign-aware, never leaking float noise. */
export const fmt = (n: number, dp = 0): string =>
  n.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });

export const pct = (n: number): string => `${Math.round(n * 100)}%`;

export const signed = (n: number, dp = 0): string =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n), dp)}`;
