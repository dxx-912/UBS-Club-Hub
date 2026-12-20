import { describe, expect, it } from "vitest";
import { laDateKey, utcToLaLocalInput } from "../time";
import { markExisting, parseImportCsv, parseLaDate, type ImportClub } from "./csv";

const clubs: ImportClub[] = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Bruin Consulting Group", slug: "bruin-consulting" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Finance Society", slug: "finance-society" },
];

const HEADER = "club_slug,type,title,starts_at,ends_at,location_or_link,application_link,source_url,confidence,notes";

function parse(...lines: string[]) {
  const result = parseImportCsv([HEADER, ...lines].join("\n"), clubs);
  if (!result.ok) throw new Error(result.error);
  return result.rows;
}

describe("parseImportCsv", () => {
  it("reads a valid timed row and converts LA time to UTC", () => {
    const [row] = parse(
      'bruin-consulting,info_session,Winter info night,2027-01-14 18:30,2027-01-14 20:00,"Kerckhoff 152",,https://bcg.example.com/events,0.9,From the events page',
    );
    expect(row.status).toBe("valid");
    if (row.status !== "valid") return;
    expect(row.line).toBe(2);
    expect(row.event).toEqual({
      club_id: clubs[0].id,
      type: "info_session",
      title: "Winter info night",
      starts_at: "2027-01-15T02:30:00.000Z", // PST is UTC-8
      ends_at: "2027-01-15T04:00:00.000Z",
      all_day: false,
      location_or_link: "Kerckhoff 152",
      application_link: null,
      source_url: "https://bcg.example.com/events",
      confidence: 0.9,
      notes: "From the events page",
    });
  });

  it("stores a date-only deadline as 11:59 PM LA that day, all day", () => {
    const [row] = parse("finance-society,deadline,Application due,2027-04-02,,,forms.example.com/apply,https://fs.example.com,1,");
    expect(row.status).toBe("valid");
    if (row.status !== "valid") return;
    expect(row.event.all_day).toBe(true);
    expect(row.event.starts_at).toBe("2027-04-03T06:59:00.000Z"); // PDT is UTC-7
    expect(utcToLaLocalInput(row.event.starts_at)).toBe("2027-04-02T23:59");
    expect(laDateKey(row.event.starts_at)).toBe("2027-04-02");
    expect(row.event.application_link).toBe("https://forms.example.com/apply");
    expect(row.event.notes).toBeNull();
  });

  it("marks an unknown slug invalid with the reason", () => {
    const [row] = parse("no-such-club,info_session,Info night,2027-01-14 18:00,,,,https://example.com,0.8,");
    expect(row.status).toBe("invalid");
    if (row.status !== "invalid") return;
    expect(row.reasons).toEqual(['No club with the slug "no-such-club"']);
  });

  it("accepts meet_the_club", () => {
    const [row] = parse("bruin-consulting,meet_the_club,Meet BC,2027-01-14 18:00,,,,https://example.com,0.8,");
    expect(row.status).toBe("valid");
    if (row.status === "invalid") return;
    expect(row.event.type).toBe("meet_the_club");
  });

  it("marks a bad type invalid with the reason", () => {
    const [row] = parse("bruin-consulting,info,Info night,2027-01-14 18:00,,,,https://example.com,0.8,");
    expect(row.status).toBe("invalid");
    if (row.status !== "invalid") return;
    expect(row.reasons).toHaveLength(1);
    expect(row.reasons[0]).toMatch(/^Unknown type "info"\. Use one of: info_session, application_open, deadline, meet_the_club, coffee_chat/);
  });

  it("keeps going past bad rows and reports each problem", () => {
    const rows = parse(
      "bruin-consulting,coffee_chat,Chats,2027-02-30 12:00,,,,https://example.com,1.5,",
      ",deadline,,2027-01-20,,,,,,",
      "bruin-consulting,coffee_chat,Chats,2027-01-20 12:00,,,,https://example.com,0.7,",
    );
    expect(rows.map((r) => r.status)).toEqual(["invalid", "invalid", "valid"]);
    if (rows[0].status !== "invalid" || rows[1].status !== "invalid") return;
    expect(rows[0].reasons.join(" | ")).toMatch(/starts_at "2027-02-30 12:00" isn't a date/);
    expect(rows[0].reasons.join(" | ")).toMatch(/confidence must be from 0 to 1/);
    expect(rows[1].reasons).toEqual(
      expect.arrayContaining(["club_slug is missing", "title is missing", "source_url is missing", "confidence is missing"]),
    );
  });

  it("marks a repeat of an earlier row (same club, type, LA day) as a duplicate", () => {
    const rows = parse(
      "finance-society,deadline,Apps due,2027-04-02,,,,https://fs.example.com,1,",
      "finance-society,deadline,Application deadline,2027-04-02 17:00,,,,https://fs.example.com/join,0.8,",
    );
    expect(rows[1]).toMatchObject({ status: "duplicate", duplicateOf: { line: 2 } });
  });

  it("matches events already in the database", () => {
    const rows = parse("finance-society,deadline,Apps due,2027-04-02,,,,https://fs.example.com,1,");
    const marked = markExisting(rows, [
      { id: "e1", club_id: clubs[1].id, type: "deadline", starts_at: "2027-04-02T19:00:00Z", title: "Due", status: "approved" },
    ]);
    expect(marked[0]).toMatchObject({ status: "duplicate", duplicateOf: { eventId: "e1" } });
  });

  it("rejects a file without the required columns", () => {
    const result = parseImportCsv("club,type,title\nx,deadline,y", clubs);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/missing club_slug, starts_at, source_url, confidence/);
  });

  it("handles a BOM, CRLF line endings, quoted commas and blank lines", () => {
    const text =
      `\uFEFF${HEADER}\r\n\r\n` + `bruin-consulting,other,"Case night, part 2",2027-01-21 19:00,,,,https://example.com,0.6,\r\n`;
    const result = parseImportCsv(text, clubs);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows[0]).toMatchObject({ status: "valid", line: 3, event: { title: "Case night, part 2" } });
  });
});

describe("parseLaDate", () => {
  it("accepts the two formats and nothing else", () => {
    expect(parseLaDate("2027-01-14 09:05")).toEqual({ utc: "2027-01-14T17:05:00.000Z", allDay: false });
    expect(parseLaDate("2027-01-14")?.allDay).toBe(true);
    expect(parseLaDate("01/14/2027")).toBeNull();
    expect(parseLaDate("2027-01-14 25:00")).toBeNull();
  });
});
