import "server-only";
import { requireAdmin } from "./auth";
import type { EventStatus } from "./constants";
import { createServiceClient } from "./supabase/admin";
import { LIMITS } from "./pipeline/config";
import type { AdminEvent, Club, ClubSummary, PipelineRun, SourceHealth } from "./types";

/**
 * Admin reads. Not cached, and every function checks the admin session
 * itself before using the service role key.
 */

/**
 * A missing column or table (Postgres 42703 / 42P01) almost always means a
 * migration hasn't been run yet, so say which one to run.
 */
function dbError(what: string, error: { code?: string; message: string }): Error {
  if (error.code === "42703" || error.code === "42P01") {
    return new Error(
      `${what}: ${error.message}. The database is missing a migration: run the files in supabase/migrations/ ` +
        "that haven't been applied yet (CSV import needs 0004_import.sql).",
    );
  }
  return new Error(`${what}: ${error.message}`);
}

const EVENT_COLUMNS =
  "id,club_id,type,title,starts_at,ends_at,all_day,location_or_link,application_link,source_url,found_at,last_checked_at,confidence,status,evidence_text,evidence_image_url,notes,club:clubs(id,name,slug,category)";

function toAdminEvent(row: Record<string, unknown>): AdminEvent {
  const club = Array.isArray(row.club) ? row.club[0] : row.club;
  return { ...(row as AdminEvent), club: (club ?? null) as ClubSummary | null };
}

export async function listEvents(status: EventStatus | "all"): Promise<AdminEvent[]> {
  await requireAdmin();
  let query = createServiceClient().from("events").select(EVENT_COLUMNS);
  if (status !== "all") query = query.eq("status", status);
  query =
    status === "pending"
      ? query.order("found_at", { ascending: true })
      : query.order("starts_at", { ascending: false });
  const { data, error } = await query.limit(500);
  if (error) throw dbError("Could not load events", error);
  return (data ?? []).map(toAdminEvent);
}

export async function countPendingEvents(): Promise<number> {
  await requireAdmin();
  const { count, error } = await createServiceClient()
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw dbError("Could not count events", error);
  return count ?? 0;
}

export async function getEvent(id: string): Promise<AdminEvent | null> {
  await requireAdmin();
  const { data, error } = await createServiceClient()
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError("Could not load event", error);
  return data ? toAdminEvent(data) : null;
}

export async function listAllClubs(): Promise<Club[]> {
  await requireAdmin();
  const { data, error } = await createServiceClient()
    .from("clubs")
    .select("*")
    .order("active", { ascending: false })
    .order("name");
  if (error) throw dbError("Could not load clubs", error);
  return (data ?? []) as Club[];
}

export async function getClub(id: string): Promise<Club | null> {
  await requireAdmin();
  const { data, error } = await createServiceClient()
    .from("clubs")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError("Could not load club", error);
  return (data as Club) ?? null;
}

// Pipeline ----------------------------------------------------------------

export async function listRuns(limit = 20): Promise<PipelineRun[]> {
  await requireAdmin();
  const { data, error } = await createServiceClient()
    .from("pipeline_runs")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw dbError("Could not load runs", error);
  return (data ?? []) as PipelineRun[];
}

/** Sources that keep failing, are blocked by robots.txt, or need a sign-in. */
export async function listProblemSources(): Promise<SourceHealth[]> {
  await requireAdmin();
  const { data, error } = await createServiceClient()
    .from("sources")
    .select("id,url,kind,last_fetched_at,last_status,last_error,consecutive_failures,club:clubs(id,name,slug,category)")
    .or(`consecutive_failures.gte.${LIMITS.failingThreshold},last_status.eq.blocked,last_status.eq.needs_login,last_status.eq.unavailable`)
    .order("consecutive_failures", { ascending: false })
    .limit(200);
  if (error) throw dbError("Could not load sources", error);
  return (data ?? []).map((row) => {
    const club = Array.isArray(row.club) ? row.club[0] : row.club;
    return { ...(row as unknown as SourceHealth), club: (club ?? null) as ClubSummary | null };
  });
}
