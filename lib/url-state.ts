/**
 * Update query params without a server round trip. Next.js keeps
 * useSearchParams() in sync with window.history.replaceState.
 */
export function replaceSearchParams(updates: Record<string, string | null>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

/** "a,b,c" -> only the values that are allowed. */
export function parseList<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  if (!value) return [];
  const set = new Set<string>(allowed);
  return [...new Set(value.split(","))].filter((v): v is T => set.has(v));
}
