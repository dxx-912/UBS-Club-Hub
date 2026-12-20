import { laDateKey } from "./time";

/**
 * Two events are the same if they share a club, a type and a calendar date
 * (in Los Angeles time). See CLAUDE.md, Pipeline: Dedupe.
 */
export type DedupeFields = {
  club_id: string;
  type: string;
  starts_at: string | Date;
};

export function dedupeKey(event: DedupeFields): string {
  return `${event.club_id}|${event.type}|${laDateKey(event.starts_at)}`;
}

export function isSameEvent(a: DedupeFields, b: DedupeFields): boolean {
  return dedupeKey(a) === dedupeKey(b);
}

export function findDuplicate<T extends DedupeFields>(
  candidate: DedupeFields,
  existing: readonly T[],
): T | undefined {
  const key = dedupeKey(candidate);
  return existing.find((e) => dedupeKey(e) === key);
}
