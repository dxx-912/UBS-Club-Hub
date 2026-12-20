import { describe, expect, it } from "vitest";
import { eventInputSchema, parseClubCsvRow, slugify } from "./schemas";

describe("parseClubCsvRow", () => {
  it("parses a CSV row and fills in defaults", () => {
    const result = parseClubCsvRow({
      name: "Sample Investment Society",
      slug: "",
      category: "finance",
      description: "  A club.  ",
      website_url: "example.com/investing",
      instagram_handle: "@sample_handle",
      linktree_url: "",
      application_form_url: "",
      application_questions: '["Why finance?"]',
      active: "",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toMatchObject({
      slug: "sample-investment-society",
      description: "A club.",
      website_url: "https://example.com/investing",
      instagram_handle: "sample_handle",
      linktree_url: null,
      application_questions: ["Why finance?"],
      active: true,
    });
  });

  it("rejects an unknown category", () => {
    expect(parseClubCsvRow({ name: "X", category: "fraternity" }).success).toBe(false);
  });
});

describe("eventInputSchema", () => {
  const base = {
    club_id: "11111111-1111-4111-8111-111111111111",
    type: "info_session",
    title: "Info night",
    starts_at: "2027-01-14T18:00",
    ends_at: "2027-01-14T19:30",
    location_or_link: "",
    application_link: "",
    source_url: "https://example.com/events",
    status: "approved",
    mark_checked: "on",
  };

  it("converts LA times to UTC", () => {
    const parsed = eventInputSchema.parse(base);
    expect(parsed.starts_at).toBe("2027-01-15T02:00:00.000Z");
    expect(parsed.ends_at).toBe("2027-01-15T03:30:00.000Z");
    expect(parsed.location_or_link).toBeNull();
    expect(parsed.mark_checked).toBe(true);
  });

  it("requires a web source URL", () => {
    expect(eventInputSchema.safeParse({ ...base, source_url: "" }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...base, source_url: "javascript:alert(1)" }).success).toBe(false);
  });

  it("rejects an end before the start", () => {
    expect(eventInputSchema.safeParse({ ...base, ends_at: "2027-01-14T17:00" }).success).toBe(false);
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("Product & Tech Club!")).toBe("product-and-tech-club");
  });
});

describe("eventInputSchema all day", () => {
  it("stores an all-day event at 11:59 PM LA on its date", () => {
    const parsed = eventInputSchema.parse({
      club_id: "11111111-1111-4111-8111-111111111111",
      type: "deadline",
      title: "Apps due",
      starts_at: "2027-01-14T09:00",
      ends_at: "",
      all_day: "on",
      source_url: "https://example.com",
      status: "pending",
    });
    expect(parsed.all_day).toBe(true);
    expect(parsed.starts_at).toBe("2027-01-15T07:59:00.000Z");
  });
});
