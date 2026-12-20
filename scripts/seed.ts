/**
 * Seed clubs from /data/clubs.csv (columns match the clubs table).
 *
 *   npm run seed                    upsert clubs and their sources
 *   npm run seed -- --sample-events also add placeholder events for testing
 *
 * Safe to run more than once: clubs are upserted by slug, sources by
 * (club_id, url), and sample events are only added once.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "csv-parse/sync";
import { createClient } from "@supabase/supabase-js";
import { parseClubCsvRow, type ClubInput } from "../lib/schemas";
import { sourcesForClub } from "../lib/sources";
import { addDaysToKey, laDateKey, laLocalToUtc } from "../lib/time";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  process.exit(1);
}
const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

async function main() {
  const csvPath = join(process.cwd(), "data", "clubs.csv");
  const rows = parse(readFileSync(csvPath, "utf8"), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  const clubs: (ClubInput & { application_questions: unknown })[] = [];
  let bad = 0;
  rows.forEach((row, i) => {
    const result = parseClubCsvRow(row);
    if (result.success) {
      clubs.push(result.data);
    } else {
      bad++;
      const problems = result.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`);
      console.warn(`Row ${i + 2} skipped (${row.name || "no name"}): ${problems.join("; ")}`);
    }
  });

  // A blank application_questions cell must not wipe questions the pipeline
  // read from a club's form, so those rows are upserted without that column.
  const withQuestions = clubs.filter((c) => c.application_questions != null);
  const withoutQuestions = clubs
    .filter((c) => c.application_questions == null)
    .map((c) => {
      const rest: Partial<typeof c> = { ...c };
      delete rest.application_questions;
      return rest;
    });
  const saved: { id: string; slug: string; website_url: string | null; linktree_url: string | null; application_form_url: string | null }[] = [];
  for (const batch of [withQuestions, withoutQuestions]) {
    if (batch.length === 0) continue;
    const { data, error } = await supabase
      .from("clubs")
      .upsert(batch, { onConflict: "slug" })
      .select("id,slug,website_url,linktree_url,application_form_url");
    if (error) throw error;
    saved.push(...data);
  }
  console.log(`Clubs: ${saved.length} saved${bad ? `, ${bad} skipped` : ""}.`);

  const sources = saved.flatMap((c) => sourcesForClub(c.id, c));
  if (sources.length) {
    const { error: srcError } = await supabase
      .from("sources")
      .upsert(sources, { onConflict: "club_id,url", ignoreDuplicates: true });
    if (srcError) throw srcError;
  }
  console.log(`Sources: ${sources.length} checked.`);

  if (process.argv.includes("--sample-events")) {
    await seedSampleEvents(saved);
  }
}

/** Placeholder events relative to today, so every page has something to show. */
async function seedSampleEvents(clubs: { id: string; slug: string; website_url: string | null }[]) {
  const { count } = await supabase
    .from("events")
    .select("id", { count: "exact", head: true })
    .like("title", "[Sample]%");
  if (count) {
    console.log("Sample events already exist. Skipping.");
    return;
  }

  const today = laDateKey(new Date());
  const at = (days: number, time: string) =>
    laLocalToUtc(`${addDaysToKey(today, days)}T${time}`).toISOString();

  const plan = [
    { type: "info_session", title: "Winter info session", days: 2, time: "18:00", end: "19:30", status: "approved" },
    { type: "coffee_chat", title: "Coffee chats with members", days: 4, time: "12:00", end: "14:00", status: "approved" },
    { type: "deadline", title: "Application deadline", days: 5, time: "23:59", status: "approved" },
    { type: "application_open", title: "Applications open", days: 1, time: "09:00", status: "approved" },
    { type: "deadline", title: "Application deadline", days: 12, time: "23:59", status: "approved" },
    { type: "interview", title: "First round interviews", days: 15, time: "10:00", end: "17:00", status: "approved" },
    { type: "info_session", title: "Meet the board night", days: 9, time: "19:00", end: "20:30", status: "pending" },
    { type: "coffee_chat", title: "Drop-in coffee chats", days: 20, time: "15:00", status: "pending" },
  ];

  const events = plan.map((p, i) => {
    const club = clubs[i % clubs.length];
    return {
      club_id: club.id,
      type: p.type,
      title: `[Sample] ${p.title}`,
      starts_at: at(p.days, p.time),
      ends_at: p.end ? at(p.days, p.end) : null,
      location_or_link: p.type === "coffee_chat" ? "Kerckhoff Coffee House" : "Placeholder room, Bruin Walk",
      application_link: p.type === "deadline" || p.type === "application_open" ? "https://example.com/apply" : null,
      source_url: club.website_url ?? "https://example.com",
      confidence: p.status === "pending" ? 0.8 : 1,
      status: p.status,
    };
  });

  const { error } = await supabase.from("events").insert(events);
  if (error) throw error;
  console.log(`Sample events: ${events.length} added (${events.filter((e) => e.status === "pending").length} pending review).`);
}

main().catch((err) => {
  console.error("Seed failed:", err.message ?? err);
  process.exit(1);
});
