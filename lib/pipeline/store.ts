import type { SupabaseClient } from "@supabase/supabase-js";
import { dedupeKey, findDuplicate } from "../dedupe";
import type { ExtractedEvent } from "../extraction/schema";

/**
 * Writes pipeline results. New events go in as pending. An event that
 * already exists (same club, type and LA day, any status) only gets its
 * last_checked_at updated, so rejected events stay rejected and admin edits
 * are never overwritten.
 */

/** Keeps one event per dedupe key, the most confident one. */
export function dedupeBatch<T extends ExtractedEvent>(clubId: string, events: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const e of events) {
    const key = dedupeKey({ club_id: clubId, type: e.type, starts_at: e.starts_at });
    const current = best.get(key);
    if (!current || e.confidence > current.confidence) best.set(key, e);
  }
  return [...best.values()];
}

type ExistingEvent = { id: string; club_id: string; type: string; starts_at: string };

/** Splits extracted events into ones we already have (by id) and new ones. */
export function matchExisting(
  clubId: string,
  events: readonly ExtractedEvent[],
  existing: readonly ExistingEvent[],
): { seenIds: string[]; fresh: ExtractedEvent[] } {
  const seenIds: string[] = [];
  const fresh: ExtractedEvent[] = [];
  for (const e of dedupeBatch(clubId, events)) {
    const dup = findDuplicate({ club_id: clubId, type: e.type, starts_at: e.starts_at }, existing);
    if (dup) {
      if (!seenIds.includes(dup.id)) seenIds.push(dup.id);
    } else {
      fresh.push(e);
    }
  }
  return { seenIds, fresh };
}

const DAY_PAD_MS = 36 * 3600_000;

export async function saveExtracted(
  db: SupabaseClient,
  args: { clubId: string; events: readonly ExtractedEvent[]; runId: string | null; now: Date },
): Promise<{ found: number; inserted: number; updated: number }> {
  const { clubId, events, runId, now } = args;
  if (events.length === 0) return { found: 0, inserted: 0, updated: 0 };

  const times = events.map((e) => new Date(e.starts_at).getTime());
  const { data: existing, error } = await db
    .from("events")
    .select("id,club_id,type,starts_at")
    .eq("club_id", clubId)
    .gte("starts_at", new Date(Math.min(...times) - DAY_PAD_MS).toISOString())
    .lte("starts_at", new Date(Math.max(...times) + DAY_PAD_MS).toISOString());
  if (error) throw new Error(`Could not read existing events: ${error.message}`);

  const { seenIds, fresh } = matchExisting(clubId, events, existing ?? []);
  const nowIso = now.toISOString();

  if (seenIds.length) {
    const { error: touchError } = await db.from("events").update({ last_checked_at: nowIso }).in("id", seenIds);
    if (touchError) throw new Error(`Could not update events: ${touchError.message}`);
  }
  if (fresh.length) {
    const rows = fresh.map((e) => ({
      ...e,
      club_id: clubId,
      status: "pending",
      found_at: nowIso,
      last_checked_at: nowIso,
      run_id: runId,
    }));
    const { error: insertError } = await db.from("events").insert(rows);
    if (insertError) throw new Error(`Could not save new events: ${insertError.message}`);
  }
  return { found: events.length, inserted: fresh.length, updated: seenIds.length };
}

/** A page that hasn't changed still lists its events: mark them checked. */
export async function touchEventsFrom(
  db: SupabaseClient,
  args: { clubId: string; urls: readonly string[]; now: Date },
): Promise<void> {
  if (args.urls.length === 0) return;
  const { error } = await db
    .from("events")
    .update({ last_checked_at: args.now.toISOString() })
    .eq("club_id", args.clubId)
    .in("source_url", args.urls as string[])
    .neq("status", "rejected")
    .gte("starts_at", new Date(args.now.getTime() - DAY_PAD_MS).toISOString());
  if (error) throw new Error(`Could not update events: ${error.message}`);
}
