import { describe, expect, it } from "vitest";
import {
  addDaysToKey,
  addMonthsToKey,
  formatWhen,
  laDateKey,
  laLocalToUtc,
  laMonthDay,
  monthGrid,
  utcToLaLocalInput,
} from "./time";

describe("laLocalToUtc", () => {
  it("converts winter (PST, UTC-8) wall time", () => {
    expect(laLocalToUtc("2027-01-14T18:30").toISOString()).toBe("2027-01-15T02:30:00.000Z");
  });

  it("converts summer (PDT, UTC-7) wall time", () => {
    expect(laLocalToUtc("2027-07-01T09:00").toISOString()).toBe("2027-07-01T16:00:00.000Z");
  });

  it("round-trips with utcToLaLocalInput", () => {
    for (const local of ["2027-03-14T12:00", "2027-11-07T00:30", "2027-01-01T23:59"]) {
      expect(utcToLaLocalInput(laLocalToUtc(local))).toBe(local);
    }
  });

  it("rejects bad input", () => {
    expect(() => laLocalToUtc("next tuesday")).toThrow();
  });
});

describe("laDateKey", () => {
  it("uses the LA calendar date, not the UTC one", () => {
    // 2027-01-15 03:00 UTC is still Jan 14 in Los Angeles
    expect(laDateKey("2027-01-15T03:00:00Z")).toBe("2027-01-14");
  });
});

describe("calendar keys", () => {
  it("adds days across months and years", () => {
    expect(addDaysToKey("2026-12-30", 3)).toBe("2027-01-02");
    expect(addMonthsToKey("2027-01", -1)).toBe("2026-12");
  });

  it("builds a Sunday-first month grid", () => {
    const weeks = monthGrid("2027-01");
    expect(weeks[0][0]).toBe("2026-12-27"); // Jan 1 2027 is a Friday
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks.flat()).toContain("2027-01-31");
    expect(weeks.at(-1)![6] >= "2027-01-31").toBe(true);
  });
});

describe("laMonthDay", () => {
  it("uses the LA calendar day, not the UTC one", () => {
    // 11:59 PM Dec 23 in LA is already Dec 24 in UTC.
    expect(laMonthDay("2026-12-24T07:59:00Z")).toEqual({ month: "Dec", day: "23" });
  });
});

describe("formatWhen", () => {
  it("shows a same-day range once", () => {
    expect(formatWhen("2027-01-15T02:00:00Z", "2027-01-15T03:30:00Z")).toBe(
      "Thu, Jan 14 · 6:00 PM – 7:30 PM",
    );
  });
});

describe("formatWhen all day", () => {
  it("shows the day without a time", () => {
    expect(formatWhen("2027-01-15T07:59:00Z", null, true)).toBe("Thu, Jan 14 · All day");
    expect(formatWhen("2027-01-15T07:59:00Z", "2027-01-17T07:59:00Z", true)).toBe("Thu, Jan 14 – Sat, Jan 16");
  });
});
