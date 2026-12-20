import { z } from "zod";
import { EVENT_TYPES, type EventType } from "../constants";
import { scrubPersonal } from "../pipeline/scrub";
import { laLocalToUtc } from "../time";

/**
 * Two schemas:
 * - wireOutputSchema is what Claude is asked to return (structured output).
 *   It is kept loose so one odd event never fails the whole response.
 * - validateExtraction() checks each event strictly and drops the bad ones,
 *   turning the good ones into rows that match the events table.
 */

export const wireEventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  title: z.string(),
  start_local: z.string(),
  end_local: z.string().nullable(),
  time_stated: z.boolean(),
  location_or_link: z.string().nullable(),
  application_link: z.string().nullable(),
  page: z.number(),
  image: z.number().nullable(),
  evidence: z.string(),
  confidence: z.number(),
});
export const wireOutputSchema = z.object({ events: z.array(wireEventSchema) });
export type WireOutput = z.infer<typeof wireOutputSchema>;

/** An event ready to save (minus club_id, status and timestamps). */
export type ExtractedEvent = {
  type: EventType;
  title: string;
  starts_at: string;
  ends_at: string | null;
  location_or_link: string | null;
  application_link: string | null;
  source_url: string;
  confidence: number;
  evidence_text: string;
  evidence_image_url: string | null;
};

export type DroppedItem = { reason: string; item: unknown };

const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** "2027-02-30T10:00" matches the pattern but isn't a real date or time. */
function isRealLocal(local: string): boolean {
  const [y, mo, d, h, mi] = local.split(/[-T:]/).map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && h < 24 && mi < 60;
}

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const httpUrlOrNull = z.preprocess(
  blankToNull,
  z.url({ protocol: /^https?$/, error: "not a full http(s) link" }).max(2000).nullable(),
);

const strictEventSchema = z
  .object({
    type: z.enum(EVENT_TYPES),
    title: z.string().trim().min(1, "empty title").max(200, "title too long"),
    start_local: z.string().regex(LOCAL_DATETIME, "start is not YYYY-MM-DDTHH:mm"),
    end_local: z.preprocess(blankToNull, z.string().regex(LOCAL_DATETIME, "end is not YYYY-MM-DDTHH:mm").nullable()),
    time_stated: z.boolean(),
    location_or_link: z.preprocess(
      (v) => (typeof v === "string" ? blankToNull(v.trim()) : v),
      z.string().max(500, "location too long").nullable(),
    ),
    application_link: httpUrlOrNull,
    page: z.number().int("page is not a whole number").min(1, "page out of range"),
    image: z.number().int("image is not a whole number").min(1, "image out of range").nullable(),
    evidence: z.string().trim().min(1, "no evidence quote"),
    confidence: z.number().min(0, "confidence below 0").max(1, "confidence above 1"),
  })
  .transform((v, ctx) => {
    if (!isRealLocal(v.start_local) || (v.end_local && !isRealLocal(v.end_local))) {
      ctx.addIssue({ code: "custom", message: "date does not exist" });
      return z.NEVER;
    }
    let starts: Date;
    let ends: Date | null = null;
    try {
      starts = laLocalToUtc(v.start_local);
      if (v.end_local) ends = laLocalToUtc(v.end_local);
    } catch {
      ctx.addIssue({ code: "custom", message: "date does not exist" });
      return z.NEVER;
    }
    if (Number.isNaN(starts.getTime()) || (ends && Number.isNaN(ends.getTime()))) {
      ctx.addIssue({ code: "custom", message: "date does not exist" });
      return z.NEVER;
    }
    if (ends && ends < starts) {
      ctx.addIssue({ code: "custom", message: "ends before it starts" });
      return z.NEVER;
    }
    return { ...v, starts, ends };
  });

export type ValidationContext = {
  /** Pages in the order they were shown to Claude (page 1 first). */
  pageUrls: readonly string[];
  /** Images in the order they were shown to Claude (image 1 first). */
  imageUrls: readonly string[];
  now: Date;
};

const DAY = 24 * 3600_000;
/** Ended more than this long ago: an old post, not worth reviewing. */
const PAST_LIMIT_MS = 1 * DAY;
/** Further out than this is almost always a wrong year. */
const FUTURE_LIMIT_MS = 400 * DAY;

export function validateExtraction(
  raw: unknown,
  ctx: ValidationContext,
): { events: ExtractedEvent[]; dropped: DroppedItem[] } {
  const items =
    raw && typeof raw === "object" && Array.isArray((raw as { events?: unknown }).events)
      ? ((raw as { events: unknown[] }).events)
      : null;
  if (!items) return { events: [], dropped: [{ reason: "response has no events list", item: raw }] };

  const events: ExtractedEvent[] = [];
  const dropped: DroppedItem[] = [];

  for (const item of items) {
    const parsed = strictEventSchema.safeParse(item);
    if (!parsed.success) {
      dropped.push({ reason: parsed.error.issues.map((i) => i.message).join("; "), item });
      continue;
    }
    const v = parsed.data;
    if (v.page > ctx.pageUrls.length) {
      dropped.push({ reason: "page out of range", item });
      continue;
    }
    if (v.image != null && v.image > ctx.imageUrls.length) {
      dropped.push({ reason: "image out of range", item });
      continue;
    }
    const lastMoment = (v.ends ?? v.starts).getTime();
    if (lastMoment < ctx.now.getTime() - PAST_LIMIT_MS) {
      dropped.push({ reason: "already past", item });
      continue;
    }
    if (v.starts.getTime() > ctx.now.getTime() + FUTURE_LIMIT_MS) {
      dropped.push({ reason: "more than a year away (likely a wrong year)", item });
      continue;
    }

    events.push({
      type: v.type,
      title: v.title,
      starts_at: v.starts.toISOString(),
      ends_at: v.ends ? v.ends.toISOString() : null,
      location_or_link: v.location_or_link ? scrubPersonal(v.location_or_link) : null,
      application_link: v.application_link,
      source_url: ctx.pageUrls[v.page - 1],
      confidence: Math.round(v.confidence * 100) / 100,
      evidence_text: scrubPersonal(v.evidence).slice(0, 500),
      evidence_image_url: v.image != null ? ctx.imageUrls[v.image - 1] : null,
    });
  }

  return { events, dropped };
}
