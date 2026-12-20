import { z } from "zod";
import {
  CLUB_CATEGORIES,
  EVENT_STATUSES,
  EVENT_TYPES,
} from "./constants";
import { endOfLaDay, isLocalDateTime, laLocalToUtc } from "./time";

// Small building blocks ---------------------------------------------------

const blankToNull = (v: unknown) =>
  v == null || (typeof v === "string" && v.trim() === "") ? null : v;

const trimmed = (v: unknown) => (typeof v === "string" ? v.trim() : v);

/** Adds https:// when someone types "example.com". */
const withScheme = (v: unknown) => {
  const t = trimmed(blankToNull(v));
  if (typeof t === "string" && !/^[a-z][a-z0-9+.-]*:/i.test(t)) return `https://${t}`;
  return t;
};

const httpUrl = z.url({
  protocol: /^https?$/,
  error: "Enter a full web address, like https://example.com",
});

export const optionalUrl = z.preprocess(withScheme, httpUrl.max(2000).nullable());
export const requiredUrl = z.preprocess(withScheme, httpUrl.max(2000));

const optionalText = (max: number) =>
  z.preprocess((v) => trimmed(blankToNull(v)), z.string().max(max).nullable());

const checkbox = z.preprocess(
  (v) => v === true || v === "on" || v === "true" || v === "1",
  z.boolean(),
);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes");

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const instagramHandle = z.preprocess(
  (v) => {
    const t = trimmed(blankToNull(v));
    return typeof t === "string" ? t.replace(/^@/, "") : t;
  },
  z
    .string()
    .regex(/^[A-Za-z0-9._]{1,30}$/, "Instagram handles use letters, numbers, dots and underscores")
    .nullable(),
);

// Clubs -------------------------------------------------------------------

export const clubInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  slug: slugSchema,
  category: z.enum(CLUB_CATEGORIES),
  description: optionalText(1000),
  website_url: optionalUrl,
  instagram_handle: instagramHandle,
  linktree_url: optionalUrl,
  application_form_url: optionalUrl,
  active: checkbox,
});
export type ClubInput = z.infer<typeof clubInputSchema>;

/** One row of /data/clubs.csv. Columns match the clubs table. */
export const clubCsvRowSchema = clubInputSchema.extend({
  slug: z.preprocess(blankToNull, slugSchema.nullable()),
  active: z.preprocess((v) => {
    const t = trimmed(blankToNull(v));
    if (t == null) return true;
    return typeof t === "string" ? ["true", "yes", "1"].includes(t.toLowerCase()) : t;
  }, z.boolean()),
  application_questions: z.preprocess((v, ctx) => {
    const t = trimmed(blankToNull(v));
    if (t == null || typeof t !== "string") return t;
    try {
      return JSON.parse(t);
    } catch {
      ctx.addIssue({ code: "custom", message: "application_questions must be valid JSON" });
      return z.NEVER;
    }
  }, z.unknown().nullable()),
});

export function parseClubCsvRow(row: Record<string, unknown>) {
  const result = clubCsvRowSchema.safeParse(row);
  if (!result.success) return result;
  const data = result.data;
  return {
    success: true as const,
    data: { ...data, slug: data.slug ?? slugify(data.name) },
  };
}

// Events ------------------------------------------------------------------

const localDateTime = z
  .string()
  .trim()
  .refine(isLocalDateTime, "Pick a date and time");

export const eventInputSchema = z
  .object({
    club_id: z.uuid("Pick a club"),
    type: z.enum(EVENT_TYPES, "Pick a type"),
    title: z.string().trim().min(1, "Title is required").max(200),
    starts_at: localDateTime,
    ends_at: z.preprocess(blankToNull, localDateTime.nullable()),
    all_day: checkbox,
    location_or_link: optionalText(500),
    application_link: optionalUrl,
    source_url: requiredUrl,
    status: z.enum(EVENT_STATUSES),
    mark_checked: checkbox,
  })
  .transform((v) => {
    // All day: keep the date, store 11:59 PM LA (same as date-only imports).
    const toUtc = (local: string) => (v.all_day ? endOfLaDay(local.slice(0, 10)) : laLocalToUtc(local)).toISOString();
    return { ...v, starts_at: toUtc(v.starts_at), ends_at: v.ends_at ? toUtc(v.ends_at) : null };
  })
  .refine((v) => !v.ends_at || v.ends_at >= v.starts_at, {
    path: ["ends_at"],
    message: "End time must be after the start time",
  });
export type EventInput = z.infer<typeof eventInputSchema>;

/** Field errors keyed by field name, for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
