import { describe, expect, it } from "vitest";
import { EVENT_TYPES } from "./constants";
import {
  INVITE_ONLY_TYPES,
  PUBLIC_EVENT_TYPES,
  STUDENT_TYPE_LABELS,
  filterInviteOnly,
  filterPublic,
  isHiddenFromStudents,
  isInviteOnlyType,
  isPublicType,
} from "./visibility";

describe("visibility", () => {
  it("shows exactly the four public types", () => {
    expect([...PUBLIC_EVENT_TYPES].sort()).toEqual(["application_open", "deadline", "info_session", "meet_the_club"]);
    for (const t of PUBLIC_EVENT_TYPES) {
      expect(isPublicType(t)).toBe(true);
      expect(isHiddenFromStudents(t)).toBe(false);
    }
  });

  it("treats coffee chats, interviews and invite-only events as invite only and hidden", () => {
    expect([...INVITE_ONLY_TYPES].sort()).toEqual(["coffee_chat", "interview", "invite_event"]);
    for (const t of INVITE_ONLY_TYPES) {
      expect(isPublicType(t)).toBe(false);
      expect(isInviteOnlyType(t)).toBe(true);
      expect(isHiddenFromStudents(t)).toBe(true);
    }
  });

  it("hides other, and anything unknown", () => {
    expect(isHiddenFromStudents("other")).toBe(true);
    expect(isInviteOnlyType("other")).toBe(false);
    expect(isPublicType("party")).toBe(false);
    expect(isHiddenFromStudents("")).toBe(true);
  });

  it("puts every event type in exactly one bucket", () => {
    for (const t of EVENT_TYPES) {
      const buckets = [isPublicType(t), isInviteOnlyType(t), t === "other"].filter(Boolean);
      expect(buckets, t).toHaveLength(1);
    }
  });

  it("filters lists without changing order", () => {
    const events = EVENT_TYPES.map((type, i) => ({ id: i, type }));
    expect(filterPublic(events).map((e) => e.type)).toEqual([
      "info_session",
      "application_open",
      "deadline",
      "meet_the_club",
    ]);
    expect(filterInviteOnly(events).map((e) => e.type)).toEqual(["coffee_chat", "interview", "invite_event"]);
    expect(filterPublic([])).toEqual([]);
  });

  it("labels deadlines for students as Applications close", () => {
    expect(STUDENT_TYPE_LABELS.deadline).toBe("Applications close");
    expect(STUDENT_TYPE_LABELS.meet_the_club).toBe("Meet the club");
  });
});
