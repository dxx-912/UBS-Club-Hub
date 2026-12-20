import { z } from "zod";
import { formatTime, laDateKey, laLocalToUtc } from "./time";
import type { PublicEvent } from "./types";

/**
 * "I got invited" personal events. These live ONLY in the student's browser
 * (localStorage). Never send them to Supabase, never put them in the ICS
 * feed, and never import this module from server code that talks to the
 * database.
 *
 * Every storage access is wrapped in try/catch: private mode, a full disk or
 * hand-edited data must never break the page. Bad entries are dropped, not
 * thrown.
 */

export const PERSONAL_STORAGE_KEY = "brh:personal-events";
/** Fired on window after this tab writes, so other components re-read. */
export const PERSONAL_CHANGE_EVENT = "brh:personal-events-change";

export const PERSONAL_ROUND_TYPES = ["coffee_chat", "interview", "other"] as const;
export type PersonalRoundType = (typeof PERSONAL_ROUND_TYPES)[number];

export const PERSONAL_ROUND_LABELS: Record<PersonalRoundType, string> = {
  coffee_chat: "Coffee chat",
  interview: "Interview",
  other: "Other round",
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const blankToNull = (v: unknown) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v);
const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? blankToNull(v.trim()) : blankToNull(v)),
    z.string().max(max, `Keep this under ${max} characters`).nullable(),
  );
const optionalDate = z.preprocess(
  blankToNull,
  z
    .string()
    .regex(DATE_RE, "Pick a date")
    .refine((d) => !Number.isNaN(Date.parse(`${d}T12:00:00Z`)), "Pick a real date")
    .nullable(),
);
const optionalTime = z.preprocess(blankToNull, z.string().regex(TIME_RE, "Pick a time").nullable());

const inputObject = z.object({
  type: z.enum(PERSONAL_ROUND_TYPES, "Pick a round type"),
  title: z.string().trim().min(1, "Give it a title").max(200, "Keep the title under 200 characters"),
  date: optionalDate,
  start_time: optionalTime,
  end_time: optionalTime,
  location: optionalText(500),
  logistics: optionalText(2000),
  notes: optionalText(2000),
});

function checkTimes(v: z.infer<typeof inputObject>, ctx: z.RefinementCtx) {
  if (!v.date && (v.start_time || v.end_time)) {
    ctx.addIssue({ code: "custom", path: ["date"], message: "Add a date to go with the time" });
  }
  if (v.end_time && !v.start_time) {
    ctx.addIssue({ code: "custom", path: ["start_time"], message: "Add a start time too" });
  }
  if (v.start_time && v.end_time && v.end_time < v.start_time) {
    ctx.addIssue({ code: "custom", path: ["end_time"], message: "End time must be after the start time" });
  }
}

/** What the student can edit in the form. */
export const personalEventInputSchema = inputObject.superRefine(checkTimes);
export type PersonalEventInput = z.infer<typeof personalEventInputSchema>;

/** A saved personal event, as stored. */
export const personalEventSchema = inputObject
  .extend({
    id: z.string().min(1).max(100),
    club_slug: z.string().min(1).max(100),
    club_name: z.string().min(1).max(200),
    /** The club's approved event this came from, if any. */
    source_event_id: z.string().max(100).nullable(),
    updated_at: z.string().max(40),
  })
  .superRefine(checkTimes);
export type PersonalEvent = z.infer<typeof personalEventSchema>;

/** The parts of a club the form needs. */
export type PersonalClub = { slug: string; name: string };

/** Storage-like object, so tests can pass a fake. */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

/** window.localStorage, or null when it's missing or blocked. */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The raw stored string, or null. Never throws. */
export function readRaw(storage: KeyValueStorage | null = browserStorage()): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(PERSONAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Parse the stored string. Missing, broken or wrong-shaped data gives []; bad entries are dropped. */
export function parsePersonalEvents(raw: string | null): PersonalEvent[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: PersonalEvent[] = [];
  const seen = new Set<string>();
  for (const item of data) {
    const result = personalEventSchema.safeParse(item);
    if (result.success && !seen.has(result.data.id)) {
      seen.add(result.data.id);
      out.push(result.data);
    }
  }
  return sortPersonalEvents(out);
}

export function readPersonalEvents(storage: KeyValueStorage | null = browserStorage()): PersonalEvent[] {
  return parsePersonalEvents(readRaw(storage));
}

/** Save the whole list. Returns false if the browser refused (private mode, storage full). */
export function writePersonalEvents(
  events: PersonalEvent[],
  storage: KeyValueStorage | null = browserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PERSONAL_STORAGE_KEY, JSON.stringify(events));
  } catch {
    return false;
  }
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(PERSONAL_CHANGE_EVENT));
  } catch {
    // Nothing listening is fine.
  }
  return true;
}

/** Add or replace (by id). Returns false if it couldn't be saved. */
export function savePersonalEvent(event: PersonalEvent, storage: KeyValueStorage | null = browserStorage()): boolean {
  const checked = personalEventSchema.safeParse(event);
  if (!checked.success) return false;
  const rest = readPersonalEvents(storage).filter((e) => e.id !== event.id);
  return writePersonalEvents([...rest, checked.data], storage);
}

export function deletePersonalEvent(id: string, storage: KeyValueStorage | null = browserStorage()): boolean {
  return writePersonalEvents(
    readPersonalEvents(storage).filter((e) => e.id !== id),
    storage,
  );
}

export function newPersonalEventId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    // Fall through.
  }
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Build a stored event from form input. */
export function toPersonalEvent(
  input: PersonalEventInput,
  meta: { id?: string; club: PersonalClub; source_event_id: string | null },
  now: Date = new Date(),
): PersonalEvent {
  return {
    ...input,
    id: meta.id ?? newPersonalEventId(),
    club_slug: meta.club.slug,
    club_name: meta.club.name,
    source_event_id: meta.source_event_id,
    updated_at: now.toISOString(),
  };
}

/** Form values (all strings) for an <input>-based form. */
export type PersonalFormValues = Record<keyof PersonalEventInput, string>;

const EMPTY_FORM: PersonalFormValues = {
  type: "coffee_chat",
  title: "",
  date: "",
  start_time: "",
  end_time: "",
  location: "",
  logistics: "",
  notes: "",
};

const laTime = (iso: string) => {
  // "HH:MM" in LA, 24-hour, from the same formatter rules as the rest of the site.
  const local = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
  return local === "24:00" ? "00:00" : local;
};

/** Prefill from the club's listed round, or a blank form for "Add a round". */
export function formValuesFrom(source: PublicEvent | PersonalEvent | null): PersonalFormValues {
  if (!source) return { ...EMPTY_FORM };
  if ("club_slug" in source) {
    return {
      type: source.type,
      title: source.title,
      date: source.date ?? "",
      start_time: source.start_time ?? "",
      end_time: source.end_time ?? "",
      location: source.location ?? "",
      logistics: source.logistics ?? "",
      notes: source.notes ?? "",
    };
  }
  const type: PersonalRoundType =
    source.type === "coffee_chat" || source.type === "interview" ? source.type : "other";
  const sameDayEnd = source.ends_at && laDateKey(source.ends_at) === laDateKey(source.starts_at);
  return {
    ...EMPTY_FORM,
    type,
    title: source.title,
    date: laDateKey(source.starts_at),
    start_time: source.all_day ? "" : laTime(source.starts_at),
    end_time: !source.all_day && sameDayEnd && source.ends_at ? laTime(source.ends_at) : "",
    location: source.location_or_link ?? "",
  };
}

/** Sort key: dated events by date and time (no time sorts first that day), undated last. */
export function personalSortKey(e: Pick<PersonalEvent, "date" | "start_time">): string {
  return e.date ? `${e.date}T${e.start_time ?? "00:00"}` : "9999";
}

export function sortPersonalEvents(events: PersonalEvent[]): PersonalEvent[] {
  return [...events].sort((a, b) => personalSortKey(a).localeCompare(personalSortKey(b)));
}

/** UTC ISO of the start, for merging with club events. Null when undated. */
export function personalStartsAt(e: Pick<PersonalEvent, "date" | "start_time">): string | null {
  if (!e.date) return null;
  try {
    return laLocalToUtc(`${e.date}T${e.start_time ?? "00:00"}`).toISOString();
  } catch {
    return null;
  }
}

/** "6:30 PM – 7:00 PM", "6:30 PM", or "Time not set". */
export function formatPersonalTime(e: Pick<PersonalEvent, "date" | "start_time" | "end_time">): string {
  if (!e.date || !e.start_time) return "Time not set";
  const fmt = (t: string) => formatTime(laLocalToUtc(`${e.date}T${t}`));
  return e.end_time ? `${fmt(e.start_time)} – ${fmt(e.end_time)}` : fmt(e.start_time);
}
