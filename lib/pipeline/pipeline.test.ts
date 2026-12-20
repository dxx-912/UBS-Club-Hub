import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ExtractedEvent } from "../extraction/schema";
import { readHtml } from "./collect";
import { parseRobots } from "./fetch";
import { formAsText, isGoogleFormUrl, isGoogleSignIn, parseGoogleForm } from "./forms";
import { clubDomains, keepLinktreeLink, linktreeTargets } from "./linktree";
import { scrubPersonal } from "./scrub";
import { dedupeBatch, matchExisting } from "./store";

const fixture = (file: string) => readFileSync(join(__dirname, "../extraction/fixtures", file), "utf8");

describe("Google Forms", () => {
  const form = parseGoogleForm(fixture("google-form.html"))!;

  it("reads the title, description and questions, skipping section breaks", () => {
    expect(form.title).toBe("Bruin Investment Society — Winter 2027 Application");
    expect(form.questions.map((q) => q.text)).toEqual([
      "Full name",
      "Year",
      'Why do you want to join? Use "we" or "I" — either is fine.',
      "Upload your resume (PDF)",
      "Which info session did you attend?",
    ]);
  });

  it("keeps type, required, options and help text", () => {
    const year = form.questions[1];
    expect(year).toMatchObject({ type: "multiple_choice", required: true });
    expect(year.options).toEqual(["First year", "Second year", "Third year", "Fourth year", "Transfer"]);
    expect(form.questions[2]).toMatchObject({ type: "paragraph", help: "Keep it under 250 words." });
    expect(form.questions[3]).toMatchObject({ type: "file_upload", required: false });
    expect(form.questions[4]).toMatchObject({ type: "checkboxes", options: ["Jan 12", "Jan 14", "None"] });
  });

  it("removes personal contact details from the description", () => {
    expect(form.description).not.toContain("310-555-1234");
    expect(form.description).not.toContain("alex.member@g.ucla.edu");
    expect(formAsText(form)).toContain("due Friday, January 22 at 11:59 PM");
  });

  it("returns null for pages without form data", () => {
    expect(parseGoogleForm("<html><body>Hello</body></html>")).toBeNull();
  });

  it("recognizes form links and sign-in redirects", () => {
    expect(isGoogleFormUrl("https://docs.google.com/forms/d/e/abc/viewform")).toBe(true);
    expect(isGoogleFormUrl("https://forms.gle/abc")).toBe(true);
    expect(isGoogleFormUrl("https://docs.google.com/document/d/abc")).toBe(false);
    expect(isGoogleSignIn("https://accounts.google.com/v3/signin/identifier?continue=x")).toBe(true);
    expect(readHtml("https://forms.gle/abc", "https://accounts.google.com/ServiceLogin", "<html></html>").kind).toBe("login");
  });
});

describe("link-in-bio pages", () => {
  const club = { website_url: "https://www.bruininvesting.org", application_form_url: null };
  const tree = "https://links.example.com/bruininvesting";
  const page = readHtml(tree, tree, fixture("link-in-bio.html"));

  it("follows only the club's own site, Google Forms and known event pages", () => {
    if (page.kind !== "page") throw new Error("expected a page");
    expect(linktreeTargets(page.links, tree, clubDomains(club))).toEqual([
      "https://bruininvesting.org/recruiting",
      "https://www.bruininvesting.org/events?utm_source=links",
      "https://docs.google.com/forms/d/e/1FAIpQLSdExample/viewform",
      "https://forms.gle/XyZ987",
      "https://lu.ma/bruin-investing-info-night",
    ]);
  });

  it("doesn't treat shared hosts as the club's own domain", () => {
    expect(clubDomains({ website_url: "https://sites.google.com/view/club", application_form_url: "https://forms.gle/x" })).toEqual([]);
    expect(keepLinktreeLink("https://sites.google.com/view/other-club", [])).toBe(false);
    expect(keepLinktreeLink("https://evil-bruininvesting.org/", ["bruininvesting.org"])).toBe(false);
    expect(keepLinktreeLink("https://apply.bruininvesting.org/", ["bruininvesting.org"])).toBe(true);
  });

  it("doesn't send the profile picture to Claude", () => {
    if (page.kind !== "page") throw new Error("expected a page");
    expect(page.images).toEqual([]);
  });
});

describe("robots.txt", () => {
  it("honors a blanket disallow for unknown bots (as Linktree has)", () => {
    const rules = parseRobots("https://linktr.ee/robots.txt", "User-agent: Applebot\nAllow: /\n\nUser-agent: *\nDisallow: /\n");
    expect(rules.isAllowed("https://linktr.ee/someclub")).toBe(false);
  });

  it("allows Google Forms under docs.google.com's rules", () => {
    const rules = parseRobots(
      "https://docs.google.com/robots.txt",
      "User-agent: *\nAllow: /forms\nAllow: /$\nDisallow: /\n",
    );
    expect(rules.isAllowed("https://docs.google.com/forms/d/e/abc/viewform")).toBe(true);
    expect(rules.isAllowed("https://docs.google.com/spreadsheets/d/abc")).toBe(false);
  });

  it("follows a group naming our bot", () => {
    const rules = parseRobots("https://club.example/robots.txt", "User-agent: BruinRecruitingHub\nDisallow: /private\n");
    expect(rules.isAllowed("https://club.example/private/x")).toBe(false);
    expect(rules.isAllowed("https://club.example/events")).toBe(true);
  });
});

describe("saving dedupe", () => {
  const clubId = "11111111-1111-1111-1111-111111111111";
  const event = (overrides: Partial<ExtractedEvent>): ExtractedEvent => ({
    type: "info_session",
    title: "Info Session",
    starts_at: "2027-01-13T02:00:00.000Z",
    ends_at: null,
    location_or_link: null,
    application_link: null,
    source_url: "https://club.example/p",
    confidence: 0.8,
    evidence_text: "Jan 12, 6 PM",
    evidence_image_url: null,
    ...overrides,
  });

  it("keeps the most confident of two events on the same LA day", () => {
    const kept = dedupeBatch(clubId, [
      event({ confidence: 0.6 }),
      event({ starts_at: "2027-01-13T04:00:00.000Z", confidence: 0.9 }), // 8 PM the same LA day
      event({ type: "coffee_chat" }),
    ]);
    expect(kept).toHaveLength(2);
    expect(kept.find((e) => e.type === "info_session")?.confidence).toBe(0.9);
  });

  it("only marks an existing event as seen (any status) and inserts the rest", () => {
    const existing = [
      { id: "a", club_id: clubId, type: "info_session", starts_at: "2027-01-13T03:30:00.000Z" }, // same LA day
      { id: "b", club_id: clubId, type: "deadline", starts_at: "2027-01-20T07:59:00.000Z" },
    ];
    const { seenIds, fresh } = matchExisting(clubId, [
      event({}),
      event({ type: "deadline", starts_at: "2027-01-19T07:59:00.000Z" }), // a different day
    ], existing);
    expect(seenIds).toEqual(["a"]);
    expect(fresh.map((e) => e.type)).toEqual(["deadline"]);
  });
});

describe("scrubPersonal", () => {
  it("removes emails and US phone numbers but keeps dates and times", () => {
    expect(scrubPersonal("Jan 12 at 6:00 PM, call 310.555.1234 or mail a.b@c.io")).toBe(
      "Jan 12 at 6:00 PM, call [phone removed] or mail [email removed]",
    );
    expect(scrubPersonal("2027-01-12 18:00")).toBe("2027-01-12 18:00");
  });
});
