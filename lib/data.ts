import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isSupabaseConfigured } from "./env";
import { createPublicClient } from "./supabase/public";
import { addDaysToKey, laDateKey, startOfLaDay } from "./time";
import type { Club, ClubSummary, PublicEvent } from "./types";
import { filterInviteOnly, filterPublic } from "./visibility";

/**
 * Public, cached reads. They use the anon key, so row level security only
 * lets them see active clubs and approved events. Admin changes call
 * updateTag("clubs") / updateTag("events") to refresh them right away.
 */

const CLUB_COLUMNS =
  "id,name,slug,category,description,website_url,instagram_handle,linktree_url,application_form_url,application_questions,active";

const EVENT_COLUMNS =
  "id,club_id,type,title,starts_at,ends_at,all_day,location_or_link,application_link,source_url,last_checked_at,club:clubs!inner(id,name,slug,category)";

export async function getActiveClubs(): Promise<Club[]> {
  "use cache";
  cacheTag("clubs");
  cacheLife("minutes");
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await createPublicClient()
    .from("clubs")
    .select(CLUB_COLUMNS)
    .eq("active", true)
    .order("name");
  if (error) throw new Error(`Could not load clubs: ${error.message}`);
  return (data ?? []) as Club[];
}

/**
 * Every approved event, of any type, from the start of the current school
 * year (Aug 1) onward, oldest first, so fall dates stay on the calendar
 * through winter and spring. Not for student views on its own: use
 * getPublishedEvents (public types) or the club directory's invite-only rounds.
 */
async function getApprovedEvents(): Promise<PublicEvent[]> {
  "use cache";
  cacheTag("events", "clubs");
  cacheLife("minutes");
  if (!isSupabaseConfigured()) return [];

  const from = startOfLaDay(schoolYearStartKey(laDateKey(new Date()))).toISOString();

  const { data, error } = await createPublicClient()
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("status", "approved")
    .gte("starts_at", from)
    .order("starts_at");
  if (error) throw new Error(`Could not load events: ${error.message}`);

  return (data ?? []).map((row) => {
    const club = (Array.isArray(row.club) ? row.club[0] : row.club) as ClubSummary;
    return { ...row, club } as PublicEvent;
  });
}

/** Approved events students see by default (public types only, see lib/visibility.ts). */
export async function getPublishedEvents(): Promise<PublicEvent[]> {
  "use cache";
  cacheTag("events", "clubs");
  cacheLife("minutes");
  return filterPublic(await getApprovedEvents());
}

/** Aug 1 of the school year that contains this LA date key (YYYY-MM-DD). */
export function schoolYearStartKey(todayKey: string): string {
  const year = Number(todayKey.slice(0, 4));
  const month = Number(todayKey.slice(5, 7));
  return `${month >= 8 ? year : year - 1}-08-01`;
}

export function isUpcoming(event: Pick<PublicEvent, "starts_at" | "ends_at">, now: Date) {
  return new Date(event.ends_at ?? event.starts_at).getTime() >= now.getTime();
}

export type HomeData = {
  closingThisWeek: PublicEvent[];
  upcoming: PublicEvent[];
};

/** Deadlines in the next 7 days, then the next events of any kind. */
export async function getHomeData(): Promise<HomeData> {
  "use cache";
  cacheTag("events", "clubs");
  cacheLife("minutes");

  const now = new Date();
  const events = await getPublishedEvents();
  const weekEnd = startOfLaDay(addDaysToKey(laDateKey(now), 8)).getTime();

  const upcoming = events.filter((e) => isUpcoming(e, now));
  const closingThisWeek = upcoming.filter(
    (e) => e.type === "deadline" && new Date(e.starts_at).getTime() < weekEnd,
  );
  const closingIds = new Set(closingThisWeek.map((e) => e.id));

  return {
    closingThisWeek,
    upcoming: upcoming.filter((e) => !closingIds.has(e.id)).slice(0, 12),
  };
}

export type ClubWithDates = Club & {
  /** Next three public dates. */
  nextEvents: PublicEvent[];
  /** Upcoming invite-only rounds (coffee chats, interviews, invite-only events), shown marked "Invite only". */
  inviteRounds: PublicEvent[];
};

/** Every active club with its next three public dates and its invite-only rounds. */
export async function getClubDirectory(): Promise<ClubWithDates[]> {
  "use cache";
  cacheTag("events", "clubs");
  cacheLife("minutes");

  const now = new Date();
  const [clubs, events] = await Promise.all([getActiveClubs(), getApprovedEvents()]);
  const upcoming = events.filter((e) => isUpcoming(e, now));
  const publicUpcoming = filterPublic(upcoming);
  const inviteUpcoming = filterInviteOnly(upcoming);

  return clubs.map((club) => ({
    ...club,
    nextEvents: publicUpcoming.filter((e) => e.club_id === club.id).slice(0, 3),
    inviteRounds: inviteUpcoming.filter((e) => e.club_id === club.id),
  }));
}
