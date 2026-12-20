/**
 * Parses an events import file (CLAUDE.md, "Current data mode: CSV import").
 *
 * Pure: no database. The caller passes the clubs (to match club_slug) and,
 * separately, existing events to check with `markExisting`.
 */
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { EVENT_TYPES, type EventType } from "../constants";
import { dedupeKey, findDuplicate } from "../dedupe";
import { optionalUrl, requiredUrl } from "../schemas";
import { endOfLaDay, laLocalToUtc } from "../time";
import { IMPORT_COLUMNS, IMPORT_LIMITS, REQUIRED_COLUMNS } from "./format";

export { IMPORT_COLUMNS, IMPORT_LIMITS, REQUIRED_COLUMNS };

export type ImportClub = { id: string; name: string; slug: string };

/** What goes into the events table (status, found_at and last_checked_at are added on insert). */
export type ImportEvent = {
  club_id: string;
  type: EventType;
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location_or_link: string | null;
  application_link: string | null;
  source_url: string;
  confidence: number;
  notes: string | null;
};

export type DuplicateOf = { line: number } | { eventId: string; title: string; status: string };

export type ImportRow = {
  /** Line in the file (the header is line 1). */
  line: number;
  raw: Record<string, string>;
} & (
  | { status: "valid"; event: ImportEvent }
  | { status: "invalid"; reasons: string[] }
  | { status: "duplicate"; event: ImportEvent; duplicateOf: DuplicateOf }
);

export type ParseResult = { ok: true; rows: ImportRow[]; warnings: string[] } | { ok: false; error: string };

// Dates ---------------------------------------------------------------------

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/;

/**
 * "YYYY-MM-DD HH:MM" (Los Angeles time) or "YYYY-MM-DD" (all day, stored as
 * 11:59 PM that day so a deadline is still open all day). Returns null if the
 * text isn't one of those or isn't a real date.
 */
export function parseLaDate(text: string): { utc: string; allDay: boolean } | null {
  const value = text.trim();
  const dateOnly = DATE_ONLY.exec(value);
  if (dateOnly) {
    if (!isRealDate(+dateOnly[1], +dateOnly[2], +dateOnly[3])) return null;
    return { utc: endOfLaDay(value).toISOString(), allDay: true };
  }
  const dt = DATE_TIME.exec(value);
  if (dt) {
    const [, y, mo, d, h, mi] = dt;
    if (!isRealDate(+y, +mo, +d) || +h > 23 || +mi > 59) return null;
    return { utc: laLocalToUtc(`${y}-${mo}-${d}T${h.padStart(2, "0")}:${mi}`).toISOString(), allDay: false };
  }
  return null;
}

function isRealDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// Row schema ----------------------------------------------------------------

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const dateField = (label: string) =>
  z.string().transform((v, ctx) => {
    const parsed = parseLaDate(v);
    if (!parsed) {
      ctx.addIssue({
        code: "custom",
        message: `${label} "${v}" isn't a date. Use YYYY-MM-DD HH:MM (Los Angeles time) or YYYY-MM-DD`,
      });
      return z.NEVER;
    }
    return parsed;
  });

/** Web address column. lib/schemas adds https:// to "example.com"; its messages are written for forms, so say which column. */
function urlField<T>(label: string, schema: z.ZodType<T>, required: boolean) {
  return z.unknown().transform((v, ctx): T => {
    if (required && blank(v) === undefined) {
      ctx.addIssue({ code: "custom", message: `${label} is missing` });
      return z.NEVER;
    }
    const result = schema.safeParse(v);
    if (!result.success) {
      ctx.addIssue({ code: "custom", message: `${label} "${v}" isn't a valid web address` });
      return z.NEVER;
    }
    return result.data;
  });
}

const rowSchema = z
  .object({
    club_slug: z.preprocess(blank, z.string("club_slug is missing").trim().toLowerCase()),
    type: z.preprocess(
      blank,
      z.string("type is missing").trim().pipe(
        z.enum(EVENT_TYPES, {
          error: (issue) => `Unknown type "${issue.input}". Use one of: ${EVENT_TYPES.join(", ")}`,
        }),
      ),
    ),
    title: z.preprocess(blank, z.string("title is missing").trim().max(200, "title is over 200 characters")),
    starts_at: z.preprocess(blank, z.string("starts_at is missing").pipe(dateField("starts_at"))),
    ends_at: z.preprocess(blank, dateField("ends_at").optional()),
    location_or_link: z.preprocess(blank, z.string().trim().max(500, "location_or_link is over 500 characters").optional()),
    application_link: urlField("application_link", optionalUrl, false),
    source_url: urlField("source_url", requiredUrl, true),
    confidence: z.preprocess(
      blank,
      z
        .string("confidence is missing")
        .trim()
        .transform(Number)
        .pipe(
          z
            .number("confidence must be a number from 0 to 1")
            .min(0, "confidence must be from 0 to 1")
            .max(1, "confidence must be from 0 to 1"),
        ),
    ),
    notes: z.preprocess(blank, z.string().trim().max(2000, "notes are over 2000 characters").optional()),
  })
  .refine((r) => !r.ends_at || r.ends_at.utc >= r.starts_at.utc, {
    path: ["ends_at"],
    message: "ends_at is before starts_at",
  });

/** Short, plain reasons, one per problem. */
function reasonsOf(error: z.ZodError): string[] {
  return error.issues.map((issue) => issue.message);
}

// File ----------------------------------------------------------------------

/**
 * Parses the file and validates every row. Rows that repeat an earlier row
 * (same club, type and Los Angeles day) are marked duplicate.
 */
export function parseImportCsv(text: string, clubs: readonly ImportClub[]): ParseResult {
  if (Buffer.byteLength(text, "utf8") > IMPORT_LIMITS.maxBytes) {
    return { ok: false, error: `The file is larger than ${IMPORT_LIMITS.maxBytes / 1000} KB. Split it into smaller files.` };
  }

  let records: { record: string[]; info: { lines: number } }[];
  try {
    records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      info: true,
    }) as unknown as typeof records;
  } catch (err) {
    return { ok: false, error: `This doesn't read as a CSV file: ${(err as Error).message}` };
  }
  if (records.length === 0) return { ok: false, error: "The file is empty." };

  const header = records[0].record.map((h) => h.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) {
    return {
      ok: false,
      error: `The header row is missing ${missing.join(", ")}. The first row must name the columns: ${IMPORT_COLUMNS.join(",")}`,
    };
  }
  const dataRows = records.slice(1);
  if (dataRows.length === 0) return { ok: false, error: "The file has a header row but no events." };
  if (dataRows.length > IMPORT_LIMITS.maxRows) {
    return { ok: false, error: `The file has ${dataRows.length} rows; the limit is ${IMPORT_LIMITS.maxRows}.` };
  }

  const warnings: string[] = [];
  const unknownColumns = header.filter((h) => h && !(IMPORT_COLUMNS as readonly string[]).includes(h));
  if (unknownColumns.length) warnings.push(`Ignored unknown columns: ${unknownColumns.join(", ")}.`);

  const bySlug = new Map(clubs.map((c) => [c.slug.toLowerCase(), c]));
  const seen = new Map<string, number>();
  const rows: ImportRow[] = [];

  for (const { record, info } of dataRows) {
    const line = info.lines;
    const raw: Record<string, string> = {};
    header.forEach((h, i) => {
      if ((IMPORT_COLUMNS as readonly string[]).includes(h)) raw[h] = record[i] ?? "";
    });

    const reasons: string[] = [];
    if (record.length > header.length && record.slice(header.length).some((v) => v.trim() !== "")) {
      reasons.push(`This row has ${record.length} values but the header has ${header.length} columns`);
    }
    const parsed = rowSchema.safeParse(raw);
    if (!parsed.success) reasons.push(...reasonsOf(parsed.error));

    const slug = (raw.club_slug ?? "").trim().toLowerCase();
    const club = slug ? bySlug.get(slug) : undefined;
    if (slug && !club) reasons.push(`No club with the slug "${slug}"`);

    if (reasons.length || !parsed.success || !club) {
      rows.push({ line, raw, status: "invalid", reasons });
      continue;
    }

    const r = parsed.data;
    const event: ImportEvent = {
      club_id: club.id,
      type: r.type,
      title: r.title,
      starts_at: r.starts_at.utc,
      ends_at: r.ends_at?.utc ?? null,
      all_day: r.starts_at.allDay,
      location_or_link: r.location_or_link ?? null,
      application_link: r.application_link ?? null,
      source_url: r.source_url,
      confidence: r.confidence,
      notes: r.notes ?? null,
    };

    const key = dedupeKey(event);
    const firstLine = seen.get(key);
    if (firstLine !== undefined) {
      rows.push({ line, raw, status: "duplicate", event, duplicateOf: { line: firstLine } });
    } else {
      seen.set(key, line);
      rows.push({ line, raw, status: "valid", event });
    }
  }

  return { ok: true, rows, warnings };
}

export type ExistingEvent = { id: string; club_id: string; type: string; starts_at: string; title: string; status: string };

/** Marks valid rows that match an event already in the database (any status). */
export function markExisting(rows: readonly ImportRow[], existing: readonly ExistingEvent[]): ImportRow[] {
  return rows.map((row) => {
    if (row.status !== "valid") return row;
    const dup = findDuplicate(row.event, existing);
    if (!dup) return row;
    return {
      line: row.line,
      raw: row.raw,
      status: "duplicate",
      event: row.event,
      duplicateOf: { eventId: dup.id, title: dup.title, status: dup.status },
    };
  });
}

/** The window of starts_at values to load existing events for (padded a day and a half each side). */
export function lookupWindow(rows: readonly ImportRow[]): { from: string; to: string; clubIds: string[] } | null {
  const events = rows.flatMap((r) => (r.status === "invalid" ? [] : [r.event]));
  if (events.length === 0) return null;
  const times = events.map((e) => new Date(e.starts_at).getTime());
  const pad = 36 * 3600_000;
  return {
    from: new Date(Math.min(...times) - pad).toISOString(),
    to: new Date(Math.max(...times) + pad).toISOString(),
    clubIds: [...new Set(events.map((e) => e.club_id))],
  };
}

export function countRows(rows: readonly ImportRow[]) {
  return {
    valid: rows.filter((r) => r.status === "valid").length,
    invalid: rows.filter((r) => r.status === "invalid").length,
    duplicate: rows.filter((r) => r.status === "duplicate").length,
  };
}
