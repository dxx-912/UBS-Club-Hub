import { describe, expect, it } from "vitest";
import { dedupeKey, findDuplicate, isSameEvent } from "./dedupe";

const club = "11111111-1111-4111-8111-111111111111";

describe("dedupe", () => {
  it("treats same club, type and LA date as the same event", () => {
    expect(
      isSameEvent(
        { club_id: club, type: "deadline", starts_at: "2027-01-20T07:59:00Z" }, // Jan 19, 11:59 PM LA
        { club_id: club, type: "deadline", starts_at: "2027-01-19T20:00:00Z" }, // Jan 19, noon LA
      ),
    ).toBe(true);
  });

  it("keeps different types or dates apart", () => {
    const base = { club_id: club, type: "info_session", starts_at: "2027-01-19T20:00:00Z" };
    expect(isSameEvent(base, { ...base, type: "coffee_chat" })).toBe(false);
    expect(isSameEvent(base, { ...base, starts_at: "2027-01-21T02:00:00Z" })).toBe(false);
  });

  it("finds a match in a list", () => {
    const existing = [
      { id: "a", club_id: club, type: "deadline", starts_at: "2027-02-01T08:00:00Z" },
      { id: "b", club_id: club, type: "info_session", starts_at: "2027-01-19T20:00:00Z" },
    ];
    const dup = findDuplicate({ club_id: club, type: "info_session", starts_at: "2027-01-20T01:00:00Z" }, existing);
    expect(dup?.id).toBe("b");
    expect(dedupeKey(existing[0])).toBe(`${club}|deadline|2027-02-01`);
  });
});
