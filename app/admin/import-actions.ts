"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { EVENT_TYPE_LABELS } from "@/lib/constants";
import { isHiddenFromStudents } from "@/lib/visibility";
import {
  countRows,
  IMPORT_LIMITS,
  lookupWindow,
  markExisting,
  parseImportCsv,
  type ExistingEvent,
  type ImportRow,
} from "@/lib/import/csv";
import { createServiceClient } from "@/lib/supabase/admin";
import { formatWhen } from "@/lib/time";

/** One row of the preview table, ready to show. */
export type PreviewRow = {
  line: number;
  status: ImportRow["status"];
  club: string;
  type: string;
  /** Invite-only or other: imported, but not shown in default student views. */
  hidden: boolean;
  title: string;
  when: string;
  confidence: string;
  notes: string;
  reasons: string[];
  duplicate: { line: number } | { eventId: string; title: string; status: string } | null;
};

export type PreviewResult =
  | { ok: true; rows: PreviewRow[]; counts: ReturnType<typeof countRows>; warnings: string[] }
  | { ok: false; error: string };

export type ImportResult =
  | { ok: true; added: number; alreadyThere: number; invalid: number }
  | { ok: false; error: string };

const textSchema = z.string().max(IMPORT_LIMITS.maxBytes * 2);

/** Parses, validates and checks the file against the database. Never trusts the browser's preview. */
async function check(text: string) {
  const parsedText = textSchema.safeParse(text);
  if (!parsedText.success) return { ok: false as const, error: "The file is too large." };

  const db = createServiceClient();
  const { data: clubs, error: clubsError } = await db.from("clubs").select("id,name,slug");
  if (clubsError) return { ok: false as const, error: `Could not load clubs: ${clubsError.message}` };

  const parsed = parseImportCsv(parsedText.data, clubs ?? []);
  if (!parsed.ok) return parsed;

  let rows = parsed.rows;
  const window = lookupWindow(rows);
  if (window) {
    const { data: existing, error } = await db
      .from("events")
      .select("id,club_id,type,starts_at,title,status")
      .in("club_id", window.clubIds)
      .gte("starts_at", window.from)
      .lte("starts_at", window.to);
    if (error) return { ok: false as const, error: `Could not check existing events: ${error.message}` };
    rows = markExisting(rows, (existing ?? []) as ExistingEvent[]);
  }
  return { ok: true as const, db, rows, clubs: clubs ?? [], warnings: parsed.warnings };
}

export async function previewImport(text: string): Promise<PreviewResult> {
  await requireAdmin();
  const result = await check(text);
  if (!result.ok) return result;

  const clubName = new Map(result.clubs.map((c) => [c.id, c.name]));
  const rows: PreviewRow[] = result.rows.map((r) => {
    const e = r.status === "invalid" ? null : r.event;
    return {
      line: r.line,
      status: r.status,
      club: e ? (clubName.get(e.club_id) ?? r.raw.club_slug) : (r.raw.club_slug ?? ""),
      type: e ? EVENT_TYPE_LABELS[e.type] : (r.raw.type ?? ""),
      hidden: e ? isHiddenFromStudents(e.type) : false,
      title: e ? e.title : (r.raw.title ?? ""),
      when: e ? formatWhen(e.starts_at, e.ends_at, e.all_day) : (r.raw.starts_at ?? ""),
      confidence: e ? `${Math.round(e.confidence * 100)}%` : (r.raw.confidence ?? ""),
      notes: e ? (e.notes ?? "") : (r.raw.notes ?? ""),
      reasons: r.status === "invalid" ? r.reasons : [],
      duplicate: r.status === "duplicate" ? r.duplicateOf : null,
    };
  });
  return { ok: true, rows, counts: countRows(result.rows), warnings: result.warnings };
}

/**
 * Valid rows go in as pending. A row that matches an existing event (same
 * club, type and LA day, any status) only updates that event's
 * last_checked_at, so rejected events stay rejected and edits are kept.
 */
export async function runImport(text: string): Promise<ImportResult> {
  await requireAdmin();
  const result = await check(text);
  if (!result.ok) return result;
  const { db, rows } = result;
  const now = new Date().toISOString();

  const fresh = rows.flatMap((r) => (r.status === "valid" ? [r.event] : []));
  const seenIds = [
    ...new Set(rows.flatMap((r) => (r.status === "duplicate" && "eventId" in r.duplicateOf ? [r.duplicateOf.eventId] : []))),
  ];

  if (seenIds.length) {
    const { error } = await db.from("events").update({ last_checked_at: now }).in("id", seenIds);
    if (error) return { ok: false, error: `Could not update existing events: ${error.message}` };
  }
  if (fresh.length) {
    const { error } = await db
      .from("events")
      .insert(fresh.map((e) => ({ ...e, status: "pending", found_at: now, last_checked_at: now })));
    if (error) return { ok: false, error: `Could not add events: ${error.message}` };
  }

  // last_checked_at shows on the public site, so refresh it.
  if (seenIds.length) updateTag("events");

  const counts = countRows(rows);
  return { ok: true, added: fresh.length, alreadyThere: counts.duplicate, invalid: counts.invalid };
}
