/**
 * Time helpers. Everything is stored in UTC and shown in Los Angeles time.
 *
 * "Day keys" are plain calendar dates in LA ("2027-01-14") and "month keys"
 * are "2027-01". Calendar math on keys is done in UTC so it never shifts.
 */

export const TZ = "America/Los_Angeles";

type Parts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function toDate(value: Date | string): Date {
  return typeof value === "string" ? new Date(value) : value;
}

function laParts(value: Date | string): Parts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter.formatToParts(toDate(value))) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** LA offset from UTC in ms at a given instant (e.g. -8h in winter). */
function laOffsetMs(date: Date): number {
  const p = laParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const whole = date.getTime() - date.getUTCMilliseconds();
  return asUtc - whole;
}

/** Calendar date in LA, e.g. "2027-01-14". */
export function laDateKey(value: Date | string): string {
  const p = laParts(value);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Month in LA, e.g. "2027-01". */
export function laMonthKey(value: Date | string): string {
  return laDateKey(value).slice(0, 7);
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/;

export function isLocalDateTime(local: string): boolean {
  return LOCAL_RE.test(local);
}

/** Turn an LA wall-clock time ("2027-01-14T18:30") into a UTC Date. */
export function laLocalToUtc(local: string): Date {
  const m = LOCAL_RE.exec(local);
  if (!m) throw new Error(`Invalid local date time: ${local}`);
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = m;
  const naive = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const firstOffset = laOffsetMs(new Date(naive));
  let guess = naive - firstOffset;
  const secondOffset = laOffsetMs(new Date(guess));
  if (secondOffset !== firstOffset) guess = naive - secondOffset;
  return new Date(guess);
}

/** UTC value to the "YYYY-MM-DDTHH:mm" an <input type="datetime-local"> wants, in LA. */
export function utcToLaLocalInput(value: Date | string): string {
  const p = laParts(value);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

function keyToUtcNoon(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d ?? 1, 12));
}

export function addDaysToKey(key: string, days: number): string {
  const date = keyToUtcNoon(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function addMonthsToKey(monthKey: string, months: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, 1, 12));
  return date.toISOString().slice(0, 7);
}

/** 0 = Sunday. */
export function weekdayOfKey(key: string): number {
  return keyToUtcNoon(key).getUTCDay();
}

/** Weeks (Sunday first) covering a month, as day keys. Includes spill-over days. */
export function monthGrid(monthKey: string): string[][] {
  const first = `${monthKey}-01`;
  let cursor = addDaysToKey(first, -weekdayOfKey(first));
  const weeks: string[][] = [];
  do {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(cursor);
      cursor = addDaysToKey(cursor, 1);
    }
    weeks.push(week);
  } while (cursor.slice(0, 7) === monthKey);
  return weeks;
}

/** Time stored for all-day items (date-only deadlines): the end of that day in LA. */
export const ALL_DAY_TIME = "23:59";

/** 11:59 PM in LA on a day key, as a UTC Date. */
export function endOfLaDay(key: string): Date {
  return laLocalToUtc(`${key}T${ALL_DAY_TIME}`);
}

/** Midnight in LA at the start of a day key, as a UTC Date. */
export function startOfLaDay(key: string): Date {
  return laLocalToUtc(`${key}T00:00`);
}

// Display ---------------------------------------------------------------

const timeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hour: "numeric",
  minute: "2-digit",
});
const shortDateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  month: "short",
  day: "numeric",
});
const weekdayDateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  weekday: "short",
  month: "short",
  day: "numeric",
});
const keyDayFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "long",
  month: "long",
  day: "numeric",
});
const keyMonthFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

/** "6:30 PM" */
export function formatTime(value: Date | string): string {
  return timeFmt.format(toDate(value));
}

/** "Jan 14" */
export function formatShortDate(value: Date | string): string {
  return shortDateFmt.format(toDate(value));
}

/** { month: "Jan", day: "14" } in LA time, for date tiles. */
export function laMonthDay(value: Date | string): { month: string; day: string } {
  const parts = shortDateFmt.formatToParts(toDate(value));
  return {
    month: parts.find((p) => p.type === "month")?.value ?? "",
    day: parts.find((p) => p.type === "day")?.value ?? "",
  };
}

/** "Thu, Jan 14" */
export function formatWeekdayDate(value: Date | string): string {
  return weekdayDateFmt.format(toDate(value));
}

/**
 * "Thu, Jan 14 · 6:30 PM", or a range "… · 6:30 – 8:00 PM".
 * All-day events: "Thu, Jan 14 · All day", or "Thu, Jan 14 – Sat, Jan 16".
 */
export function formatWhen(startsAt: string, endsAt: string | null, allDay = false): string {
  const day = formatWeekdayDate(startsAt);
  if (allDay) {
    if (endsAt && laDateKey(endsAt) !== laDateKey(startsAt)) return `${day} – ${formatWeekdayDate(endsAt)}`;
    return `${day} · All day`;
  }
  const start = formatTime(startsAt);
  if (!endsAt) return `${day} · ${start}`;
  if (laDateKey(endsAt) !== laDateKey(startsAt)) {
    return `${day} ${start} – ${formatWeekdayDate(endsAt)} ${formatTime(endsAt)}`;
  }
  return `${day} · ${start} – ${formatTime(endsAt)}`;
}

/** "Thursday, January 14" from a day key. */
export function formatDayKey(key: string): string {
  return keyDayFmt.format(keyToUtcNoon(key));
}

/** "January 2027" from a month key. */
export function formatMonthKey(monthKey: string): string {
  return keyMonthFmt.format(keyToUtcNoon(`${monthKey}-01`));
}
