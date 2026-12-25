import type { SupabaseClient } from "@supabase/supabase-js";
import { extractEvents, ExtractionError, type Usage } from "../extraction/extract";
import type { PromptImage } from "../extraction/prompt";
import { laDateKey, startOfLaDay } from "../time";
import { IMAGE_TYPES, LIMITS, type ImageType } from "./config";
import {
  fetchBusinessDiscovery,
  instagramConfig,
  instagramProfileUrl,
  normalizeInstagramHandle,
  postImageUrls,
  postsHash,
  postsToPages,
  type FetchLike,
  type InstagramConfig,
} from "./instagram";
import type { SourceOutcome } from "./run";
import { saveExtracted, touchEventsFrom } from "./store";

/**
 * The Instagram part of the daily pipeline (Phase 3).
 *
 * Each active club with an Instagram handle gets a source row of kind
 * "instagram" (url = its public profile URL, used for tracking only and never
 * fetched). Once a day per club, its recent public posts are read through
 * Meta's Business Discovery API, turned into one page per post, and sent to
 * the same Claude extraction, dedupe and pending-review flow as websites.
 *
 * A club whose account is personal, private or missing is recorded as
 * "unavailable" (a warning, not a failure) and the sync moves on.
 */

const ZERO: Usage = { input: 0, output: 0 };

export type InstagramJob = {
  sourceId: string;
  clubId: string;
  clubName: string;
  handle: string;
  url: string;
  lastHash: string | null;
  consecutiveFailures: number;
};

type ClubRow = { id: string; name: string; instagram_handle: string | null };
type SourceRow = {
  id: string;
  club_id: string;
  url: string;
  last_hash: string | null;
  last_fetched_at: string | null;
  consecutive_failures: number;
};

/**
 * Makes sure every active club with a usable Instagram handle has an
 * "instagram" source row, and follows handle changes. Does nothing in dry runs.
 */
export async function ensureInstagramSources(db: SupabaseClient): Promise<void> {
  const [{ data: clubs, error: clubError }, { data: sources, error: srcError }] = await Promise.all([
    db.from("clubs").select("id,name,instagram_handle").eq("active", true).not("instagram_handle", "is", null),
    db.from("sources").select("id,club_id,url").eq("kind", "instagram"),
  ]);
  if (clubError) throw new Error(`Could not load clubs: ${clubError.message}`);
  if (srcError) throw new Error(`Could not load Instagram sources: ${srcError.message}`);

  const byClub = new Map<string, { id: string; url: string }[]>();
  for (const s of (sources ?? []) as { id: string; club_id: string; url: string }[]) {
    byClub.set(s.club_id, [...(byClub.get(s.club_id) ?? []), { id: s.id, url: s.url }]);
  }

  for (const club of (clubs ?? []) as ClubRow[]) {
    const handle = normalizeInstagramHandle(club.instagram_handle);
    if (!handle) continue;
    const url = instagramProfileUrl(handle);
    const existing = byClub.get(club.id) ?? [];
    if (existing.some((s) => s.url === url)) continue;
    if (existing.length === 1) {
      // The handle changed: reuse the row and start fresh.
      const { error } = await db
        .from("sources")
        .update({ url, last_hash: null, last_fetched_at: null, last_status: null, last_error: null, consecutive_failures: 0 })
        .eq("id", existing[0].id);
      if (error) throw new Error(`Could not update Instagram source: ${error.message}`);
    } else if (existing.length === 0) {
      const { error } = await db
        .from("sources")
        .upsert({ club_id: club.id, url, kind: "instagram" }, { onConflict: "club_id,url", ignoreDuplicates: true });
      if (error) throw new Error(`Could not add Instagram source: ${error.message}`);
    }
  }
}

/** Instagram sources of active clubs not checked since midnight LA, oldest first. */
export async function loadDueInstagram(
  db: SupabaseClient,
  opts: { now: Date; limit: number; sourceId?: string; dry: boolean },
): Promise<InstagramJob[]> {
  if (!opts.dry) await ensureInstagramSources(db);

  const todayStart = startOfLaDay(laDateKey(opts.now)).toISOString();
  let query = db
    .from("sources")
    .select("id,club_id,url,last_hash,last_fetched_at,consecutive_failures,club:clubs!inner(id,name,instagram_handle,active)")
    .eq("kind", "instagram")
    .eq("club.active", true)
    .order("last_fetched_at", { ascending: true, nullsFirst: true })
    .limit(500);
  // A single-source run ignores the once-a-day rule only for the check the CLI already did.
  if (opts.sourceId) query = query.eq("id", opts.sourceId);
  else query = query.or(`last_fetched_at.is.null,last_fetched_at.lt.${todayStart}`);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load Instagram sources: ${error.message}`);

  const jobs: InstagramJob[] = [];
  const seenClubs = new Set<string>();
  for (const row of (data ?? []) as (SourceRow & { club: unknown })[]) {
    const club = (Array.isArray(row.club) ? row.club[0] : row.club) as ClubRow | undefined;
    if (!club || seenClubs.has(club.id)) continue;
    const handle = normalizeInstagramHandle(club.instagram_handle);
    if (!handle) continue;
    // Old rows left behind by earlier handle changes are ignored.
    if (!opts.dry && row.url !== instagramProfileUrl(handle)) continue;
    seenClubs.add(club.id);
    jobs.push({
      sourceId: row.id,
      clubId: club.id,
      clubName: club.name,
      handle,
      url: row.url,
      lastHash: row.last_hash,
      consecutiveFailures: row.consecutive_failures,
    });
    if (jobs.length >= opts.limit) break;
  }

  // Dry runs don't create rows, so add clubs that have no source row yet.
  if (opts.dry && !opts.sourceId) {
    // Clubs whose Instagram was already checked today aren't due, even without a row.
    const { data: checked } = await db
      .from("sources")
      .select("club_id")
      .eq("kind", "instagram")
      .gte("last_fetched_at", todayStart);
    for (const s of (checked ?? []) as { club_id: string }[]) seenClubs.add(s.club_id);
    const { data: clubs } = await db
      .from("clubs")
      .select("id,name,instagram_handle")
      .eq("active", true)
      .not("instagram_handle", "is", null);
    for (const club of (clubs ?? []) as ClubRow[]) {
      if (seenClubs.has(club.id) || jobs.length >= opts.limit) continue;
      const handle = normalizeInstagramHandle(club.instagram_handle);
      if (!handle) continue;
      seenClubs.add(club.id);
      jobs.push({
        sourceId: `instagram:${club.id}`,
        clubId: club.id,
        clubName: club.name,
        handle,
        url: instagramProfileUrl(handle),
        lastHash: null,
        consecutiveFailures: 0,
      });
    }
  }
  return jobs;
}

/** Downloads a flyer image the API pointed to (a Meta CDN link). */
async function downloadImage(url: string, doFetch: FetchLike): Promise<PromptImage | null> {
  try {
    const host = new URL(url).hostname.toLowerCase();
    // Never request instagram.com itself, even if a link points there.
    if (host === "instagram.com" || host.endsWith(".instagram.com")) return null;
    const res = await doFetch(url, { signal: AbortSignal.timeout(LIMITS.fetchTimeoutMs) });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!(IMAGE_TYPES as readonly string[]).includes(type)) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > LIMITS.maxImageBytes) return null;
    return { url, mediaType: type as ImageType, base64: bytes.toString("base64") };
  } catch {
    return null;
  }
}

export type InstagramProcessOptions = {
  db: SupabaseClient | null;
  dry: boolean;
  runId: string | null;
  config: Extract<InstagramConfig, { enabled: true }>;
  now: Date;
  fetch?: FetchLike;
};

async function updateSource(opts: InstagramProcessOptions, id: string, patch: Record<string, unknown>) {
  if (opts.dry || !opts.db) return;
  const { error } = await opts.db.from("sources").update(patch).eq("id", id);
  if (error) throw new Error(`Could not update source: ${error.message}`);
}

/**
 * One club's Instagram. Returns an outcome like processSource, plus
 * `stopInstagram` when our token is the problem and the rest should be skipped.
 */
export async function processInstagramSource(
  job: InstagramJob,
  opts: InstagramProcessOptions,
): Promise<SourceOutcome & { stopInstagram?: boolean }> {
  const base = {
    sourceId: job.sourceId,
    url: job.url,
    clubName: job.clubName,
    eventsFound: 0,
    eventsNew: 0,
    notes: [] as string[],
  };
  const fetchedAt = opts.now.toISOString();
  const result = await fetchBusinessDiscovery(job.handle, opts.config, { fetch: opts.fetch, now: opts.now });

  if (result.status === "unavailable") {
    // Personal, private or missing account: a warning for this club only.
    console.warn(`Instagram: ${job.clubName}: ${result.message}`);
    await updateSource(opts, job.sourceId, {
      last_fetched_at: fetchedAt,
      last_status: "unavailable",
      last_error: result.message,
      consecutive_failures: 0,
    });
    return { ...base, result: "unavailable", usage: ZERO, error: result.message };
  }
  if (result.status === "auth") {
    // Don't mark the club as checked: it gets another try once the token is fixed.
    return { ...base, result: "failed", usage: ZERO, error: result.message, stopInstagram: true };
  }
  if (result.status === "failed") {
    await updateSource(opts, job.sourceId, {
      last_fetched_at: fetchedAt,
      last_status: "failed",
      last_error: result.message,
      consecutive_failures: job.consecutiveFailures + 1,
    });
    return { ...base, result: "failed", usage: ZERO, error: result.message };
  }

  const posts = result.posts;
  const pages = postsToPages(posts, job.handle);
  const hash = postsHash(posts);
  const notes = [`${posts.length} recent post${posts.length === 1 ? "" : "s"} read through Business Discovery`];

  if (!opts.dry && hash === job.lastHash) {
    if (opts.db) await touchEventsFrom(opts.db, { clubId: job.clubId, urls: pages.map((p) => p.url), now: opts.now });
    await updateSource(opts, job.sourceId, {
      last_fetched_at: fetchedAt,
      last_status: "unchanged",
      last_error: null,
      consecutive_failures: 0,
    });
    return { ...base, notes, result: "unchanged", usage: ZERO };
  }

  let usage = ZERO;
  try {
    const images: PromptImage[] = [];
    for (const url of postImageUrls(posts, LIMITS.maxImagesPerSource)) {
      const img = await downloadImage(url, opts.fetch ?? fetch);
      if (img) images.push(img);
    }
    let events: Awaited<ReturnType<typeof extractEvents>>["events"] = [];
    let dropped: Awaited<ReturnType<typeof extractEvents>>["dropped"] = [];
    if (pages.length > 0) {
      const extracted = await extractEvents({ clubName: job.clubName, pages, images, now: opts.now });
      usage = extracted.usage;
      events = extracted.events;
      dropped = extracted.dropped;
    }
    for (const d of dropped) notes.push(`Dropped an event: ${d.reason}`);

    let inserted = 0;
    if (!opts.dry && opts.db) {
      inserted = (await saveExtracted(opts.db, { clubId: job.clubId, events, runId: opts.runId, now: opts.now })).inserted;
    }
    await updateSource(opts, job.sourceId, {
      last_fetched_at: fetchedAt,
      last_hash: hash,
      last_status: "ok",
      last_error: null,
      consecutive_failures: 0,
    });
    return {
      ...base,
      notes,
      result: "extracted",
      eventsFound: events.length,
      eventsNew: inserted,
      usage,
      events: opts.dry ? events : undefined,
      dropped: opts.dry ? dropped : undefined,
    };
  } catch (err) {
    if (err instanceof ExtractionError) usage = err.usage;
    const message = (err as Error).message;
    await updateSource(opts, job.sourceId, {
      last_fetched_at: fetchedAt,
      last_status: "failed",
      last_error: message,
      consecutive_failures: job.consecutiveFailures + 1,
    });
    return { ...base, notes, result: "failed", usage, error: message };
  }
}

export type InstagramPassResult = { more: boolean; skipped?: string };

/**
 * Works through due Instagram sources until none are left or time runs out.
 * Returns more: true when the caller should continue in another call.
 */
export async function runInstagramPass(
  db: SupabaseClient,
  opts: {
    runId: string | null;
    dry: boolean;
    sourceId?: string;
    deadline: number;
    seen: Set<string>;
    onOutcome?: (o: SourceOutcome) => void;
    record: (o: SourceOutcome) => Promise<void>;
    config?: InstagramConfig;
    fetch?: FetchLike;
  },
): Promise<InstagramPassResult> {
  const config = opts.config ?? instagramConfig();
  if (!config.enabled) {
    if (!opts.seen.has("instagram:skipped")) {
      opts.seen.add("instagram:skipped");
      console.log(config.reason);
    }
    return { more: false, skipped: config.reason };
  }

  for (;;) {
    if (Date.now() > opts.deadline) return { more: true };
    const due = (await loadDueInstagram(db, { now: new Date(), limit: 10, sourceId: opts.sourceId, dry: opts.dry })).filter(
      (j) => !opts.seen.has(j.sourceId),
    );
    if (due.length === 0) return { more: false };

    for (const job of due) {
      if (Date.now() > opts.deadline) return { more: true };
      opts.seen.add(job.sourceId);
      let outcome: SourceOutcome & { stopInstagram?: boolean };
      try {
        outcome = await processInstagramSource(job, {
          db,
          dry: opts.dry,
          runId: opts.runId,
          config,
          now: new Date(),
          fetch: opts.fetch,
        });
      } catch (err) {
        const message = (err as Error).message;
        if (!opts.dry) {
          await db
            .from("sources")
            .update({
              last_fetched_at: new Date().toISOString(),
              last_status: "failed",
              last_error: message,
              consecutive_failures: job.consecutiveFailures + 1,
            })
            .eq("id", job.sourceId);
        }
        outcome = {
          sourceId: job.sourceId, url: job.url, clubName: job.clubName, result: "failed",
          eventsFound: 0, eventsNew: 0, usage: ZERO, error: message, notes: [],
        };
      }
      opts.onOutcome?.(outcome);
      await opts.record(outcome);
      if (outcome.stopInstagram) {
        console.warn(`Instagram stopped for this run: ${outcome.error}`);
        return { more: false };
      }
      if (opts.sourceId) return { more: false };
    }
  }
}
