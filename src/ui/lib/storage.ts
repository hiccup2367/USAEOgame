/**
 * Tiny, failure-tolerant localStorage wrapper. Storage can be unavailable
 * (private mode, sandboxed iframes, school-managed browsers), so every call
 * degrades to "nothing saved" instead of throwing.
 */
const PREFIX = 'chibinomics:v1:';

export function load<T>(key: string, fallback: T, isValid: (v: unknown) => v is T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: playing still works, progress just isn’t kept */
  }
}
