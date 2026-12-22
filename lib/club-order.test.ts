import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { describe, expect, it } from "vitest";
import { CLUB_ORDER, compareClubs } from "./club-order";

describe("club order", () => {
  it("lists each club once, using slugs that exist in clubs.csv", () => {
    const rows = parse(readFileSync("data/clubs.csv", "utf8"), { columns: true }) as { slug: string }[];
    const slugs = new Set(rows.map((r) => r.slug));
    expect(new Set(CLUB_ORDER).size).toBe(CLUB_ORDER.length);
    expect(CLUB_ORDER.filter((s) => !slugs.has(s))).toEqual([]);
  });

  it("puts listed clubs first in order, then the rest A to Z", () => {
    const clubs = [
      { slug: "zeta-new", name: "Zeta New" },
      { slug: "bruin-consulting", name: "Bruin Consulting" },
      { slug: "alpha-new", name: "Alpha New" },
      { slug: "uconsulting", name: "UConsulting" },
    ];
    expect(clubs.sort(compareClubs).map((c) => c.slug)).toEqual([
      "uconsulting",
      "bruin-consulting",
      "alpha-new",
      "zeta-new",
    ]);
  });
});
