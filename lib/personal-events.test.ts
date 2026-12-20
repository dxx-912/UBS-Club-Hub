import { describe, expect, it } from "vitest";
import {
  PERSONAL_STORAGE_KEY,
  deletePersonalEvent,
  formValuesFrom,
  parsePersonalEvents,
  personalEventInputSchema,
  readPersonalEvents,
  savePersonalEvent,
  toPersonalEvent,
  writePersonalEvents,
  type KeyValueStorage,
  type PersonalEvent,
} from "./personal-events";
import type { PublicEvent } from "./types";

function memoryStorage(initial?: string): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(PERSONAL_STORAGE_KEY, initial);
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

const throwingStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

const event = (over: Partial<PersonalEvent> = {}): PersonalEvent => ({
  id: "a",
  club_slug: "bruin-consulting",
  club_name: "Bruin Consulting",
  source_event_id: null,
  type: "interview",
  title: "First round",
  date: "2027-01-20",
  start_time: "14:00",
  end_time: "14:30",
  location: "Kerckhoff 131",
  logistics: null,
  notes: null,
  updated_at: "2027-01-10T00:00:00.000Z",
  ...over,
});

describe("reading personal events", () => {
  it("returns [] when nothing is stored", () => {
    expect(readPersonalEvents(memoryStorage())).toEqual([]);
  });

  it("returns [] with no storage at all", () => {
    expect(readPersonalEvents(null)).toEqual([]);
  });

  it("returns [] for broken JSON", () => {
    expect(readPersonalEvents(memoryStorage("{not json"))).toEqual([]);
  });

  it("returns [] when the data isn't a list", () => {
    expect(parsePersonalEvents('{"id":"a"}')).toEqual([]);
    expect(parsePersonalEvents("42")).toEqual([]);
    expect(parsePersonalEvents("null")).toEqual([]);
  });

  it("drops bad entries and keeps good ones", () => {
    const raw = JSON.stringify([
      event({ id: "good" }),
      { ...event({ id: "bad-type" }), type: "info_session" },
      { ...event({ id: "bad-date" }), date: "Jan 20" },
      { ...event({ id: "bad-times" }), start_time: "15:00", end_time: "14:00" },
      { id: "missing-fields" },
      null,
      "string",
      event({ id: "good" }), // duplicate id
    ]);
    expect(parsePersonalEvents(raw).map((e) => e.id)).toEqual(["good"]);
  });

  it("returns [] when storage throws", () => {
    expect(readPersonalEvents(throwingStorage)).toEqual([]);
  });

  it("sorts by date and time, undated last", () => {
    const raw = JSON.stringify([
      event({ id: "later", date: "2027-02-01" }),
      event({ id: "undated", date: null, start_time: null, end_time: null }),
      event({ id: "sooner", date: "2027-01-05" }),
    ]);
    expect(parsePersonalEvents(raw).map((e) => e.id)).toEqual(["sooner", "later", "undated"]);
  });
});

describe("writing personal events", () => {
  it("round trips", () => {
    const storage = memoryStorage();
    expect(writePersonalEvents([event()], storage)).toBe(true);
    expect(readPersonalEvents(storage)).toEqual([event()]);
  });

  it("adds, replaces by id, and deletes", () => {
    const storage = memoryStorage();
    expect(savePersonalEvent(event({ id: "a" }), storage)).toBe(true);
    expect(savePersonalEvent(event({ id: "b", date: "2027-01-25" }), storage)).toBe(true);
    expect(savePersonalEvent(event({ id: "a", title: "Final round" }), storage)).toBe(true);
    const saved = readPersonalEvents(storage);
    expect(saved.map((e) => [e.id, e.title])).toEqual([
      ["a", "Final round"],
      ["b", "First round"],
    ]);
    expect(deletePersonalEvent("a", storage)).toBe(true);
    expect(readPersonalEvents(storage).map((e) => e.id)).toEqual(["b"]);
  });

  it("saves over broken data instead of failing", () => {
    const storage = memoryStorage("garbage");
    expect(savePersonalEvent(event(), storage)).toBe(true);
    expect(readPersonalEvents(storage)).toHaveLength(1);
  });

  it("refuses to save an invalid event", () => {
    const storage = memoryStorage();
    expect(savePersonalEvent({ ...event(), title: "" }, storage)).toBe(false);
    expect(storage.data.size).toBe(0);
  });

  it("returns false, without throwing, when storage refuses", () => {
    expect(writePersonalEvents([event()], throwingStorage)).toBe(false);
    expect(savePersonalEvent(event(), throwingStorage)).toBe(false);
    expect(deletePersonalEvent("a", throwingStorage)).toBe(false);
    expect(writePersonalEvents([event()], null)).toBe(false);
  });
});

describe("the form", () => {
  const input = (over: Record<string, string> = {}) => ({
    type: "coffee_chat",
    title: "Coffee chat",
    date: "",
    start_time: "",
    end_time: "",
    location: "",
    logistics: "",
    notes: "",
    ...over,
  });

  it("allows a round with no date", () => {
    const r = personalEventInputSchema.safeParse(input());
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.date).toBeNull();
  });

  it("needs a date when a time is set, and a start before the end", () => {
    expect(personalEventInputSchema.safeParse(input({ start_time: "10:00" })).success).toBe(false);
    expect(
      personalEventInputSchema.safeParse(input({ date: "2027-01-20", start_time: "11:00", end_time: "10:00" }))
        .success,
    ).toBe(false);
    expect(personalEventInputSchema.safeParse(input({ date: "2027-01-20", end_time: "10:00" })).success).toBe(false);
  });

  it("prefills from the club's listed round in LA time", () => {
    const source = {
      id: "evt-1",
      type: "interview",
      title: "Interviews",
      starts_at: "2027-01-21T22:00:00.000Z", // 2:00 PM PST
      ends_at: "2027-01-22T01:00:00.000Z", // 5:00 PM PST
      all_day: false,
      location_or_link: "Anderson",
    } as PublicEvent;
    expect(formValuesFrom(source)).toMatchObject({
      type: "interview",
      title: "Interviews",
      date: "2027-01-21",
      start_time: "14:00",
      end_time: "17:00",
      location: "Anderson",
    });
  });

  it("builds a stored event linked to its club and source", () => {
    const parsed = personalEventInputSchema.parse(input({ date: "2027-01-20" }));
    const saved = toPersonalEvent(
      parsed,
      { id: "x", club: { slug: "bruin-consulting", name: "Bruin Consulting" }, source_event_id: "evt-1" },
      new Date("2027-01-01T00:00:00Z"),
    );
    expect(saved).toMatchObject({ id: "x", club_slug: "bruin-consulting", source_event_id: "evt-1" });
    expect(parsePersonalEvents(JSON.stringify([saved]))).toEqual([saved]);
  });
});
